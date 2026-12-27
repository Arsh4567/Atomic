-- EloHabit v2 — Normalized Supabase Postgres Schema & Storage RLS
-- Safe to re-run (idempotent). No anon access: all user data requires authenticated Google OAuth session.

create extension if not exists pgcrypto;

-- Shared updated_at trigger (SECURITY INVOKER with pinned search_path)
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := timezone('utc', now());
  return new;
end;
$$;

-- 1. User Profiles (1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  avatar_url text,
  onboarded boolean not null default false,
  is_warmup_day boolean not null default false,
  primary_bottleneck text not null default '',
  onboarding_source text check (onboarding_source in ('gemini', 'local-fallback') or onboarding_source is null),
  onboarding_answers jsonb,
  elo numeric(7,2) not null default 850 check (elo >= 400 and elo <= 4000),
  starting_elo numeric(7,2) not null default 850 check (starting_elo >= 400 and starting_elo <= 4000),
  honor numeric(5,2) not null default 100 check (honor >= 0 and honor <= 100),
  streak integer not null default 0 check (streak >= 0),
  longest_streak integer not null default 0 check (longest_streak >= 0),
  freezes integer not null default 0 check (freezes >= 0 and freezes <= 5),
  days_elapsed integer not null default 0 check (days_elapsed >= 0),
  daily_target_override integer check (daily_target_override is null or (daily_target_override >= 1 and daily_target_override <= 6)),
  last_active_date text not null default '',
  circadian_prefs jsonb not null default '{"wakeTime":"07:00","bedTime":"22:30","autoCircadian":false,"themePreference":"dusk","monkModeActive":false}'::jsonb,
  inn_mode jsonb not null default '{"active":false,"startDate":null,"endDate":null}'::jsonb,
  micro_suck_tracker jsonb not null default '{"habitId":null,"consecutiveLowResistanceDays":0,"lastRatedDate":null,"lastResistance":null,"graduationPrompted":false}'::jsonb,
  onboarding_meta jsonb,
  system_meta jsonb,
  xp integer not null default 0 check (xp >= 0),
  coins integer not null default 0 check (coins >= 0),
  level integer not null default 1 check (level >= 1),
  progression_state jsonb not null default '{"xp":0,"level":1,"coins":0,"claimedMissionIds":[],"unlockedItems":[],"coinLedger":[],"leaderboardOptIn":true}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 2. Assigned Active Habits (up to 6)
create table if not exists public.user_habits (
  user_id uuid not null references auth.users (id) on delete cascade,
  habit_id text not null,
  sort_order integer not null default 0,
  custom_friction smallint check (custom_friction is null or (custom_friction between 1 and 5)),
  created_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, habit_id)
);

-- 3. Optional Custom Catalog Overrides
create table if not exists public.custom_catalog_habits (
  user_id uuid not null references auth.users (id) on delete cascade,
  habit_id text not null,
  payload jsonb not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, habit_id)
);

drop trigger if exists trg_custom_catalog_updated_at on public.custom_catalog_habits;
create trigger trg_custom_catalog_updated_at
  before update on public.custom_catalog_habits
  for each row execute function public.set_updated_at();

-- 4. Daily Logs & Rituals
create table if not exists public.daily_logs (
  user_id uuid not null references auth.users (id) on delete cascade,
  date_key text not null check (date_key ~ '^\d{4}-\d{2}-\d{2}$'),
  completed_deltas jsonb not null default '{}'::jsonb,
  random_challenge_habit_id text,
  random_challenge_bonus_delta numeric(5,2),
  random_challenge_completed boolean not null default false,
  deep_focus_minutes integer not null default 0 check (deep_focus_minutes >= 0),
  urges_surfed integer not null default 0 check (urges_surfed >= 0),
  urges_total integer not null default 0 check (urges_total >= 0),
  sacred_morning_done boolean not null default false,
  sacred_evening_done boolean not null default false,
  micro_suck_done boolean not null default false,
  micro_suck_resistance smallint check (micro_suck_resistance is null or (micro_suck_resistance between 1 and 5)),
  honest_slips_with_cargo integer not null default 0 check (honest_slips_with_cargo >= 0),
  honest_slips_no_cargo integer not null default 0 check (honest_slips_no_cargo >= 0),
  lock_bypasses integer not null default 0 check (lock_bypasses >= 0),
  flow_surge_triggered boolean not null default false,
  surge_bonus numeric(5,2) not null default 0,
  morning_completed boolean not null default false,
  priorities jsonb not null default '[]'::jsonb,
  micro_suck_habit_id text,
  available_hours numeric(4,2) not null default 4,
  phone_consume_minutes integer not null default 0 check (phone_consume_minutes >= 0),
  shutdown_completed boolean not null default false,
  tomorrow_inbox text not null default '',
  closed_at timestamptz,
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, date_key)
);

drop trigger if exists trg_daily_logs_updated_at on public.daily_logs;
create trigger trg_daily_logs_updated_at
  before update on public.daily_logs
  for each row execute function public.set_updated_at();

-- 5. Historical Day Summaries
create table if not exists public.day_history (
  user_id uuid not null references auth.users (id) on delete cascade,
  date_key text not null check (date_key ~ '^\d{4}-\d{2}-\d{2}$'),
  outcome text not null check (outcome in ('consistent', 'freeze', 'missed', 'warmup', 'inn')),
  elo_start numeric(7,2) not null,
  elo_end numeric(7,2) not null,
  elo_delta numeric(7,2) not null,
  honor_end numeric(5,2) not null,
  streak_end integer not null,
  freezes_end integer not null,
  k_factor_used numeric(5,2) not null,
  completed_habit_ids jsonb not null default '[]'::jsonb,
  random_challenge_completed_id text,
  freeze_awarded boolean not null default false,
  composite_score numeric(5,4),
  flow_surge_triggered boolean not null default false,
  surge_bonus numeric(5,2),
  micro_suck_bonus numeric(5,2),
  inn_protected boolean not null default false,
  primary key (user_id, date_key)
);

-- 6. Elo Rating Series Points
create table if not exists public.elo_series (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  date_key text not null check (date_key ~ '^\d{4}-\d{2}-\d{2}$'),
  elo numeric(7,2) not null,
  label text,
  unique (user_id, date_key)
);

-- 7. Focus & NSDR Sessions
create table if not exists public.focus_sessions (
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id text not null,
  completed_at timestamptz not null,
  duration_minutes integer not null check (duration_minutes >= 1),
  intention text not null default '',
  status text not null default 'completed' check (status in ('completed', 'abandoned')),
  kind text not null default 'focus' check (kind in ('focus', 'nsdr')),
  break_minutes integer,
  strict_mode boolean not null default false,
  tab_switches integer not null default 0,
  estimated_tax_minutes integer not null default 0,
  sound_preset text not null default 'none',
  gap_mode text not null default 'off',
  resume_note text,
  primary key (user_id, session_id)
);

-- 8. Urge Surf & Interceptor Events
create table if not exists public.urge_events (
  user_id uuid not null references auth.users (id) on delete cascade,
  event_id text not null,
  occurred_at timestamptz not null,
  date_key text not null check (date_key ~ '^\d{4}-\d{2}-\d{2}$'),
  target_app text not null default 'App',
  source text,
  emotion_trigger text not null default 'Unspecified',
  intervention_type text,
  wait_seconds integer not null default 0,
  outcome text not null check (outcome in ('surfed', 'redirected', 'slipped')),
  event_outcome text check (event_outcome in ('surfed', 'honest_slip_cargo', 'honest_slip_only', 'bypassed') or event_outcome is null),
  positive_cargo_action text,
  note text,
  elo_credited boolean not null default false,
  reintervention_minutes integer,
  primary key (user_id, event_id)
);

-- 9. Slip / Honest Audit Logs
create table if not exists public.slip_logs (
  user_id uuid not null references auth.users (id) on delete cascade,
  slip_id text not null,
  date_key text not null check (date_key ~ '^\d{4}-\d{2}-\d{2}$'),
  occurred_at timestamptz not null,
  type text not null check (type in ('honestSlipWithCargo', 'honestSlipNoCargo', 'lockBypassCheat')),
  positive_cargo text,
  trigger text,
  elo_delta numeric(5,2) not null,
  honor_delta numeric(5,2) not null,
  primary key (user_id, slip_id)
);

-- 10. Akrasia Locked Rules & 7-Day Pending Queue
create table if not exists public.akrasia_rules (
  user_id uuid not null references auth.users (id) on delete cascade,
  rule_id text not null,
  type text not null check (type in ('screen_time_budget', 'bedtime_curfew', 'min_focus_sprint', 'commitment_contract')),
  label text not null,
  value numeric(10,2) not null,
  unit text not null default '',
  locked boolean not null default true,
  stricter_direction text not null check (stricter_direction in ('lower', 'higher', 'boolean')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, rule_id)
);

create table if not exists public.akrasia_pending_changes (
  user_id uuid not null references auth.users (id) on delete cascade,
  change_id text not null,
  rule_id text not null,
  kind text not null check (kind in ('weaken', 'delete')),
  proposed_value numeric(10,2),
  requested_at timestamptz not null,
  effective_at timestamptz not null,
  reason text,
  primary key (user_id, change_id)
);

-- 11. Ship Log & Failure Resume
create table if not exists public.ship_logs (
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_id text not null,
  date_key text not null check (date_key ~ '^\d{4}-\d{2}-\d{2}$'),
  created_at timestamptz not null,
  summary text not null,
  category text not null check (category in ('Work/Study', 'Body', 'Craft', 'Connection')),
  minutes_logged integer,
  primary key (user_id, entry_id)
);

create table if not exists public.failure_resumes (
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_id text not null,
  date_key text not null check (date_key ~ '^\d{4}-\d{2}-\d{2}$'),
  created_at timestamptz not null,
  trigger text not null,
  loophole text not null default '',
  rule_upgrade text not null,
  primary key (user_id, entry_id)
);

-- 12. Voice Notes Metadata (audio blobs live in private storage bucket 'voice-notes')
create table if not exists public.voice_notes (
  user_id uuid not null references auth.users (id) on delete cascade,
  note_id text not null,
  created_at timestamptz not null,
  title text not null,
  transcript text not null default '',
  duration_seconds integer not null default 0,
  has_audio boolean not null default false,
  mime_type text not null default 'text/plain',
  storage_path text,
  primary key (user_id, note_id)
);

-- Indexes for fast owner-scoped reads & chronological sorts
create index if not exists idx_user_habits_user_order on public.user_habits (user_id, sort_order);
create index if not exists idx_daily_logs_user_date on public.daily_logs (user_id, date_key desc);
create index if not exists idx_day_history_user_date on public.day_history (user_id, date_key desc);
create index if not exists idx_elo_series_user_date on public.elo_series (user_id, date_key asc);
create index if not exists idx_focus_sessions_user_completed on public.focus_sessions (user_id, completed_at desc);
create index if not exists idx_urge_events_user_date on public.urge_events (user_id, date_key desc, occurred_at desc);
create index if not exists idx_slip_logs_user_date on public.slip_logs (user_id, occurred_at desc);
create index if not exists idx_akrasia_pending_user_eff on public.akrasia_pending_changes (user_id, effective_at asc);
create index if not exists idx_ship_logs_user_date on public.ship_logs (user_id, created_at desc);
create index if not exists idx_failure_resumes_user_date on public.failure_resumes (user_id, created_at desc);
create index if not exists idx_voice_notes_user_created on public.voice_notes (user_id, created_at desc);

-- Privileges: NO access for anon (guests stay local-only). Authenticated users get table DML guarded by RLS.
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on
  public.profiles,
  public.user_habits,
  public.custom_catalog_habits,
  public.daily_logs,
  public.day_history,
  public.elo_series,
  public.focus_sessions,
  public.urge_events,
  public.slip_logs,
  public.akrasia_rules,
  public.akrasia_pending_changes,
  public.ship_logs,
  public.failure_resumes,
  public.voice_notes
to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Enable RLS on every table
alter table public.profiles enable row level security;
alter table public.user_habits enable row level security;
alter table public.custom_catalog_habits enable row level security;
alter table public.daily_logs enable row level security;
alter table public.day_history enable row level security;
alter table public.elo_series enable row level security;
alter table public.focus_sessions enable row level security;
alter table public.urge_events enable row level security;
alter table public.slip_logs enable row level security;
alter table public.akrasia_rules enable row level security;
alter table public.akrasia_pending_changes enable row level security;
alter table public.ship_logs enable row level security;
alter table public.failure_resumes enable row level security;
alter table public.voice_notes enable row level security;

-- Helper block to define owner-only RLS policies cleanly (cached select auth.uid())
do $$
declare
  tbl text;
  tbls text[] := array[
    'user_habits',
    'custom_catalog_habits',
    'daily_logs',
    'day_history',
    'elo_series',
    'focus_sessions',
    'urge_events',
    'slip_logs',
    'akrasia_rules',
    'akrasia_pending_changes',
    'ship_logs',
    'failure_resumes',
    'voice_notes'
  ];
begin
  -- Profiles uses `id` as owner column
  drop policy if exists profiles_select_own on public.profiles;
  drop policy if exists profiles_insert_own on public.profiles;
  drop policy if exists profiles_update_own on public.profiles;
  drop policy if exists profiles_delete_own on public.profiles;

  create policy profiles_select_own on public.profiles for select to authenticated using ((select auth.uid()) = id);
  create policy profiles_insert_own on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
  create policy profiles_update_own on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
  create policy profiles_delete_own on public.profiles for delete to authenticated using ((select auth.uid()) = id);

  foreach tbl in array tbls loop
    execute format('drop policy if exists %I_select_own on public.%I', tbl, tbl);
    execute format('drop policy if exists %I_insert_own on public.%I', tbl, tbl);
    execute format('drop policy if exists %I_update_own on public.%I', tbl, tbl);
    execute format('drop policy if exists %I_delete_own on public.%I', tbl, tbl);

    execute format(
      'create policy %I_select_own on public.%I for select to authenticated using ((select auth.uid()) = user_id)',
      tbl, tbl
    );
    execute format(
      'create policy %I_insert_own on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)',
      tbl, tbl
    );
    execute format(
      'create policy %I_update_own on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
      tbl, tbl
    );
    execute format(
      'create policy %I_delete_own on public.%I for delete to authenticated using ((select auth.uid()) = user_id)',
      tbl, tbl
    );
  end loop;
end
$$;

-- Private Storage bucket for user-owned voice reflections
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'voice-notes',
  'voice-notes',
  false,
  15728640,
  array['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/wav', 'audio/mpeg', 'audio/x-m4a']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists voice_notes_storage_select on storage.objects;
drop policy if exists voice_notes_storage_insert on storage.objects;
drop policy if exists voice_notes_storage_update on storage.objects;
drop policy if exists voice_notes_storage_delete on storage.objects;

create policy voice_notes_storage_select on storage.objects
  for select to authenticated
  using (bucket_id = 'voice-notes' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy voice_notes_storage_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'voice-notes' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy voice_notes_storage_update on storage.objects
  for update to authenticated
  using (bucket_id = 'voice-notes' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'voice-notes' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy voice_notes_storage_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'voice-notes' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 15. Opt-in Leaderboard Entries (minimal non-PII columns only: no email or notes)
create table if not exists public.leaderboard_entries (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Member',
  elo integer not null default 850 check (elo >= 0 and elo <= 4000),
  xp integer not null default 0 check (xp >= 0),
  level integer not null default 1 check (level >= 1),
  streak integer not null default 0 check (streak >= 0),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_leaderboard_updated_at on public.leaderboard_entries;
create trigger trg_leaderboard_updated_at
  before update on public.leaderboard_entries
  for each row execute function public.set_updated_at();

grant select, insert, update, delete on public.leaderboard_entries to authenticated;
alter table public.leaderboard_entries enable row level security;

drop policy if exists leaderboard_select_auth on public.leaderboard_entries;
drop policy if exists leaderboard_insert_own on public.leaderboard_entries;
drop policy if exists leaderboard_update_own on public.leaderboard_entries;
drop policy if exists leaderboard_delete_own on public.leaderboard_entries;

create policy leaderboard_select_auth on public.leaderboard_entries
  for select to authenticated using (true);
create policy leaderboard_insert_own on public.leaderboard_entries
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy leaderboard_update_own on public.leaderboard_entries
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy leaderboard_delete_own on public.leaderboard_entries
  for delete to authenticated using ((select auth.uid()) = user_id);

-- EloHabit Social & Profile Studio Upgrade
-- Run this once in Supabase Dashboard -> SQL Editor -> New Query -> Run.
-- Safe to re-run (idempotent). Strictly authenticated-only with Row Level Security (RLS).

-- 1. Public-Safe Social Profiles (NO email, NO private habits or notes)
create table if not exists public.public_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  username text unique check (username is null or username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null default 'Member',
  bio text not null default '',
  avatar_url text,
  banner_id text not null default 'emerald-aurora',
  frame_id text not null default 'emerald-halo',
  effect_id text not null default 'aurora_shimmer',
  elo integer not null default 850 check (elo >= 0 and elo <= 4000),
  streak integer not null default 0 check (streak >= 0),
  longest_streak integer not null default 0 check (longest_streak >= 0),
  honor integer not null default 100 check (honor >= 0 and honor <= 100),
  level integer not null default 1 check (level >= 1),
  top_crest text,
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_public_profiles_username on public.public_profiles (username);

drop trigger if exists trg_public_profiles_updated_at on public.public_profiles;
create trigger trg_public_profiles_updated_at
  before update on public.public_profiles
  for each row execute function public.set_updated_at();

-- 2. Friendships (Requests + Accepted Friends)
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users (id) on delete cascade,
  addressee_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint friendships_no_self check (requester_id <> addressee_id)
);

-- Prevent duplicate or reversed friend pairs
create unique index if not exists idx_friendships_unique_pair
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create index if not exists idx_friendships_requester on public.friendships (requester_id, status);
create index if not exists idx_friendships_addressee on public.friendships (addressee_id, status);

drop trigger if exists trg_friendships_updated_at on public.friendships;
create trigger trg_friendships_updated_at
  before update on public.friendships
  for each row execute function public.set_updated_at();

-- 3. Direct Messages (Strictly between accepted friends)
create table if not exists public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users (id) on delete cascade,
  receiver_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default timezone('utc', now()),
  read_at timestamptz,
  constraint dm_no_self check (sender_id <> receiver_id)
);

create index if not exists idx_dm_pair_created
  on public.direct_messages (least(sender_id, receiver_id), greatest(sender_id, receiver_id), created_at desc);

create index if not exists idx_dm_receiver_unread
  on public.direct_messages (receiver_id, read_at) where read_at is null;

-- 4. Privileges & Row Level Security
revoke all on public.public_profiles, public.friendships, public.direct_messages from anon;
grant select, insert, update, delete on
  public.public_profiles,
  public.friendships,
  public.direct_messages
to authenticated;

alter table public.public_profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.direct_messages enable row level security;

-- public_profiles policies
drop policy if exists public_profiles_select_auth on public.public_profiles;
drop policy if exists public_profiles_insert_own on public.public_profiles;
drop policy if exists public_profiles_update_own on public.public_profiles;
drop policy if exists public_profiles_delete_own on public.public_profiles;

create policy public_profiles_select_auth on public.public_profiles
  for select to authenticated using (true);
create policy public_profiles_insert_own on public.public_profiles
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy public_profiles_update_own on public.public_profiles
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy public_profiles_delete_own on public.public_profiles
  for delete to authenticated using ((select auth.uid()) = user_id);

-- friendships policies
drop policy if exists friendships_select_own on public.friendships;
drop policy if exists friendships_insert_requester on public.friendships;
drop policy if exists friendships_update_addressee on public.friendships;
drop policy if exists friendships_delete_own on public.friendships;

create policy friendships_select_own on public.friendships
  for select to authenticated
  using ((select auth.uid()) = requester_id or (select auth.uid()) = addressee_id);

create policy friendships_insert_requester on public.friendships
  for insert to authenticated
  with check ((select auth.uid()) = requester_id and status = 'pending');

create policy friendships_update_addressee on public.friendships
  for update to authenticated
  using ((select auth.uid()) = addressee_id and status = 'pending')
  with check ((select auth.uid()) = addressee_id and status = 'accepted');

create policy friendships_delete_own on public.friendships
  for delete to authenticated
  using ((select auth.uid()) = requester_id or (select auth.uid()) = addressee_id);

-- direct_messages policies (only accepted friends can message each other)
drop policy if exists dm_select_own on public.direct_messages;
drop policy if exists dm_insert_friends on public.direct_messages;
drop policy if exists dm_update_read on public.direct_messages;

create policy dm_select_own on public.direct_messages
  for select to authenticated
  using ((select auth.uid()) = sender_id or (select auth.uid()) = receiver_id);

create policy dm_insert_friends on public.direct_messages
  for insert to authenticated
  with check (
    (select auth.uid()) = sender_id
    and exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and (
          (f.requester_id = sender_id and f.addressee_id = receiver_id)
          or (f.requester_id = receiver_id and f.addressee_id = sender_id)
        )
    )
  );

create policy dm_update_read on public.direct_messages
  for update to authenticated
  using ((select auth.uid()) = receiver_id)
  with check ((select auth.uid()) = receiver_id);

-- Enable Realtime for instant friend requests & chat delivery (safe if already added)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.friendships;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.direct_messages;
    exception when duplicate_object then null;
    end;
  end if;
end $$;
