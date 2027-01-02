-- EloHabit v2 — Normalized Supabase Postgres Schema & Storage RLS
-- Safe to re-run (idempotent): run this whole file for a new project AND to upgrade an existing one.
-- No anon access: all user data requires a signed-in session.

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
  progression_state jsonb not null default '{"xp":0,"level":1,"coins":0,"claimedMissionIds":[],"unlockedItems":[],"coinLedger":[],"leaderboardOptIn":false}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- Sync revision: goes up on every save so a stale device can detect newer cloud data.
alter table public.profiles add column if not exists sync_rev bigint not null default 0;
alter table public.profiles alter column progression_state
  set default '{"xp":0,"level":1,"coins":0,"claimedMissionIds":[],"unlockedItems":[],"coinLedger":[],"leaderboardOptIn":false}'::jsonb;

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

-- The app has no leaderboard screen, so nobody else's row is readable.
create policy leaderboard_select_auth on public.leaderboard_entries
  for select to authenticated using ((select auth.uid()) = user_id);
create policy leaderboard_insert_own on public.leaderboard_entries
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy leaderboard_update_own on public.leaderboard_entries
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy leaderboard_delete_own on public.leaderboard_entries
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 16. Social & Profile Studio (authenticated-only, RLS enforced)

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

-- Blocks: `blocked_label` keeps a readable name, because a blocked profile is hidden from both sides.
create table if not exists public.user_blocks (
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  blocked_label text not null default 'Member' check (char_length(blocked_label) <= 60),
  created_at timestamptz not null default timezone('utc', now()),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_no_self check (blocker_id <> blocked_id)
);
create index if not exists idx_user_blocks_blocked on public.user_blocks (blocked_id);

-- Reports: write-only for users. Review them in the Supabase table editor.
create table if not exists public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users (id) on delete cascade,
  reported_id uuid not null references auth.users (id) on delete cascade,
  reason text not null check (reason in ('harassment', 'spam', 'impersonation', 'inappropriate', 'other')),
  details text not null default '' check (char_length(details) <= 500),
  created_at timestamptz not null default timezone('utc', now()),
  constraint user_reports_no_self check (reporter_id <> reported_id)
);

-- Helpers live in `private`, a schema the REST API does not expose.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_blocked_with(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = (select auth.uid()) and b.blocked_id = other)
       or (b.blocker_id = other and b.blocked_id = (select auth.uid()))
  );
$$;
revoke all on function private.is_blocked_with(uuid) from public, anon;
grant execute on function private.is_blocked_with(uuid) to authenticated;

create or replace function private.remove_friendship_on_block()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.friendships f
  where (f.requester_id = new.blocker_id and f.addressee_id = new.blocked_id)
     or (f.requester_id = new.blocked_id and f.addressee_id = new.blocker_id);
  return new;
end;
$$;
drop trigger if exists trg_user_blocks_unfriend on public.user_blocks;
create trigger trg_user_blocks_unfriend
  after insert on public.user_blocks
  for each row execute function private.remove_friendship_on_block();

revoke all on public.user_blocks, public.user_reports from anon, authenticated;
grant select, insert, delete on public.user_blocks to authenticated;
grant insert (reporter_id, reported_id, reason, details) on public.user_reports to authenticated;
alter table public.user_blocks enable row level security;
alter table public.user_reports enable row level security;

drop policy if exists user_blocks_select_own on public.user_blocks;
drop policy if exists user_blocks_insert_own on public.user_blocks;
drop policy if exists user_blocks_delete_own on public.user_blocks;
drop policy if exists user_reports_insert_own on public.user_reports;
create policy user_blocks_select_own on public.user_blocks
  for select to authenticated using ((select auth.uid()) = blocker_id);
create policy user_blocks_insert_own on public.user_blocks
  for insert to authenticated with check ((select auth.uid()) = blocker_id);
create policy user_blocks_delete_own on public.user_blocks
  for delete to authenticated using ((select auth.uid()) = blocker_id);
create policy user_reports_insert_own on public.user_reports
  for insert to authenticated with check ((select auth.uid()) = reporter_id);

-- 4. Privileges & Row Level Security
revoke all on public.public_profiles, public.friendships, public.direct_messages from anon;
grant select, insert, update, delete on public.public_profiles to authenticated;

-- Column-level grants: RLS decides WHICH rows can change, these decide WHICH COLUMNS.
-- Without them a recipient could rewrite a message, or an addressee could swap in a different
-- requester and forge a friendship.
revoke all on public.friendships, public.direct_messages from authenticated;
grant select, delete on public.friendships to authenticated;
grant insert (requester_id, addressee_id, status) on public.friendships to authenticated;
grant update (status) on public.friendships to authenticated;
grant select on public.direct_messages to authenticated;
grant insert (sender_id, receiver_id, body) on public.direct_messages to authenticated;
grant update (read_at) on public.direct_messages to authenticated;

alter table public.public_profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.direct_messages enable row level security;

-- public_profiles policies
drop policy if exists public_profiles_select_auth on public.public_profiles;
drop policy if exists public_profiles_insert_own on public.public_profiles;
drop policy if exists public_profiles_update_own on public.public_profiles;
drop policy if exists public_profiles_delete_own on public.public_profiles;

create policy public_profiles_select_auth on public.public_profiles
  for select to authenticated
  using (user_id = (select auth.uid()) or not private.is_blocked_with(user_id));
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
  with check (
    (select auth.uid()) = requester_id
    and status = 'pending'
    and not private.is_blocked_with(addressee_id)
  );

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
    and not private.is_blocked_with(receiver_id)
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


-- 17. Size limits on public text (NOT VALID: applies to new writes without failing on old rows)
do $$
declare
  c record;
begin
  for c in
    select * from (values
      ('public_profiles', 'public_profiles_display_name_len', 'char_length(display_name) between 1 and 40'),
      ('public_profiles', 'public_profiles_bio_len', 'char_length(bio) <= 90'),
      ('public_profiles', 'public_profiles_avatar_len', 'avatar_url is null or char_length(avatar_url) <= 65000'),
      ('public_profiles', 'public_profiles_ids_len', 'char_length(banner_id) <= 60 and char_length(frame_id) <= 60 and char_length(effect_id) <= 60 and char_length(coalesce(top_crest, '''')) <= 60'),
      ('leaderboard_entries', 'leaderboard_display_name_len', 'char_length(display_name) between 1 and 40')
    ) as t(tbl, name, expr)
  loop
    if not exists (select 1 from pg_constraint where conname = c.name) then
      execute format('alter table public.%I add constraint %I check (%s) not valid', c.tbl, c.name, c.expr);
    end if;
  end loop;
end
$$;

-- 18. Plausibility limits on public scores
-- Habits are self-reported, so the database cannot prove a score. It can stop impossible ones:
-- public Elo, XP and streak may only rise as fast as an honest user could earn them.
-- A user's own private numbers are never changed.
create table if not exists private.score_anchor (
  user_id uuid primary key references auth.users (id) on delete cascade,
  day date not null,
  elo integer not null,
  xp integer not null,
  streak integer not null
);
insert into private.score_anchor (user_id, day, elo, xp, streak)
select l.user_id, (timezone('utc', now()))::date, l.elo, l.xp, l.streak from public.leaderboard_entries l
on conflict (user_id) do nothing;
insert into private.score_anchor (user_id, day, elo, xp, streak)
select p.id, (timezone('utc', now()))::date, round(p.elo)::int, p.xp, p.streak from public.profiles p
on conflict (user_id) do nothing;

create or replace function private.limit_public_score()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  a private.score_anchor;
  today date := (timezone('utc', now()))::date;
  days integer;
  has_xp boolean := tg_table_name = 'leaderboard_entries';
begin
  select * into a from private.score_anchor where user_id = new.user_id for update;
  if not found then
    -- First public score: allow for progress made as a guest, within reason.
    insert into private.score_anchor values (new.user_id, today, 1300, 3000, 30)
    on conflict (user_id) do nothing;
    select * into a from private.score_anchor where user_id = new.user_id for update;
  end if;
  days := greatest(1, today - a.day + 1);

  new.elo := greatest(400, least(new.elo, a.elo + 70 * days));
  new.streak := greatest(0, least(new.streak, a.streak + days));
  if has_xp then
    new.xp := greatest(0, least(new.xp, a.xp + 1500 * days));
    new.level := floor(sqrt(new.xp / 100.0))::int + 1;
  else
    new.level := least(new.level, floor(sqrt((a.xp + 1500 * days) / 100.0))::int + 1);
    new.longest_streak := greatest(new.streak, least(new.longest_streak, a.streak + days + 365));
  end if;

  -- Move the anchor once a day, using accepted values, so repeated saves cannot ratchet it up.
  if a.day < today then
    if has_xp then
      update private.score_anchor
      set day = today, elo = new.elo, streak = new.streak, xp = new.xp
      where user_id = new.user_id;
    else
      update private.score_anchor
      set day = today, elo = new.elo, streak = new.streak
      where user_id = new.user_id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_leaderboard_limit_score on public.leaderboard_entries;
create trigger trg_leaderboard_limit_score
  before insert or update on public.leaderboard_entries
  for each row execute function private.limit_public_score();
drop trigger if exists trg_public_profiles_limit_score on public.public_profiles;
create trigger trg_public_profiles_limit_score
  before insert or update on public.public_profiles
  for each row execute function private.limit_public_score();

-- 19. Sync: revision bump + one atomic, conflict-checked save
create or replace function public.bump_sync_rev()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.sync_rev = old.sync_rev then
    new.sync_rev := old.sync_rev + 1;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_profiles_bump_rev on public.profiles;
create trigger trg_profiles_bump_rev
  before update on public.profiles
  for each row execute function public.bump_sync_rev();

-- Saves everything or nothing. If the cloud moved past `p_expected_rev`, nothing is written and
-- the client gets {"ok":false,"conflict":true}: it then loads, merges and tries again.
create or replace function public.push_user_state(p_expected_rev bigint, p_payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  cur bigint;
  inserted integer;
  t record;
  cols text;
  sets text;
  rows_json jsonb;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if pg_column_size(p_payload) > 4000000 then
    raise exception 'Sync payload too large' using errcode = '54000';
  end if;

  select sync_rev into cur from public.profiles where id = uid for update;
  if cur is null then
    insert into public.profiles (id) values (uid) on conflict (id) do nothing;
    get diagnostics inserted = row_count;
    if inserted = 0 then
      return jsonb_build_object('ok', false, 'conflict', true);
    end if;
    cur := 0;
  elsif cur <> p_expected_rev then
    return jsonb_build_object('ok', false, 'conflict', true, 'rev', cur);
  end if;

  update public.profiles p set
    email = r.email, display_name = r.display_name, avatar_url = r.avatar_url,
    onboarded = r.onboarded, is_warmup_day = r.is_warmup_day,
    primary_bottleneck = r.primary_bottleneck, onboarding_source = r.onboarding_source,
    onboarding_answers = r.onboarding_answers, onboarding_meta = r.onboarding_meta,
    system_meta = r.system_meta, xp = r.xp, coins = r.coins, level = r.level,
    progression_state = r.progression_state, elo = r.elo, starting_elo = r.starting_elo,
    honor = r.honor, streak = r.streak, longest_streak = r.longest_streak, freezes = r.freezes,
    days_elapsed = r.days_elapsed, daily_target_override = r.daily_target_override,
    last_active_date = r.last_active_date, circadian_prefs = r.circadian_prefs,
    inn_mode = r.inn_mode, micro_suck_tracker = r.micro_suck_tracker,
    sync_rev = cur + 1
  from jsonb_populate_record(null::public.profiles, p_payload -> 'profile') r
  where p.id = uid;

  -- Small sets are replaced as a whole when present in the payload
  for t in
    select * from (values
      ('user_habits', 'habit_id,sort_order,custom_friction'),
      ('custom_catalog_habits', 'habit_id,payload'),
      ('akrasia_rules', 'rule_id,type,label,value,unit,locked,stricter_direction,created_at,updated_at'),
      ('akrasia_pending_changes', 'change_id,rule_id,kind,proposed_value,requested_at,effective_at,reason')
    ) as v(tbl, cols)
  loop
    if jsonb_typeof(p_payload -> t.tbl) = 'array' then
      execute format('delete from public.%I where user_id = $1', t.tbl) using uid;
      execute format(
        'insert into public.%1$I (user_id,%2$s) select $1,%2$s from jsonb_populate_recordset(null::public.%1$I, $2)',
        t.tbl, t.cols
      ) using uid, p_payload -> t.tbl;
    end if;
  end loop;

  -- A reset wipes old logs so they do not come back on the next load
  if coalesce((p_payload ->> 'reset')::boolean, false) then
    foreach cols in array array['day_history', 'elo_series', 'daily_logs', 'focus_sessions', 'urge_events', 'slip_logs', 'ship_logs', 'failure_resumes', 'voice_notes'] loop
      execute format('delete from public.%I where user_id = $1', cols) using uid;
    end loop;
  end if;

  -- Logs only receive new or changed rows. Column lists are fixed here, never taken from the client.
  for t in
    select * from (values
      ('daily_logs', 'date_key', 'date_key,completed_deltas,random_challenge_habit_id,random_challenge_bonus_delta,random_challenge_completed,deep_focus_minutes,urges_surfed,urges_total,sacred_morning_done,sacred_evening_done,micro_suck_done,micro_suck_resistance,honest_slips_with_cargo,honest_slips_no_cargo,lock_bypasses,flow_surge_triggered,surge_bonus,morning_completed,priorities,micro_suck_habit_id,available_hours,phone_consume_minutes,shutdown_completed,tomorrow_inbox,closed_at'),
      ('day_history', 'date_key', 'date_key,outcome,elo_start,elo_end,elo_delta,honor_end,streak_end,freezes_end,k_factor_used,completed_habit_ids,random_challenge_completed_id,freeze_awarded,composite_score,flow_surge_triggered,surge_bonus,micro_suck_bonus,inn_protected'),
      ('elo_series', 'date_key', 'date_key,elo,label'),
      ('focus_sessions', 'session_id', 'session_id,completed_at,duration_minutes,intention,status,kind,break_minutes,strict_mode,tab_switches,estimated_tax_minutes,sound_preset,gap_mode,resume_note'),
      ('urge_events', 'event_id', 'event_id,occurred_at,date_key,target_app,source,emotion_trigger,intervention_type,wait_seconds,outcome,event_outcome,positive_cargo_action,note,elo_credited,reintervention_minutes'),
      ('slip_logs', 'slip_id', 'slip_id,date_key,occurred_at,type,positive_cargo,trigger,elo_delta,honor_delta'),
      ('ship_logs', 'entry_id', 'entry_id,date_key,created_at,summary,category,minutes_logged'),
      ('failure_resumes', 'entry_id', 'entry_id,date_key,created_at,trigger,loophole,rule_upgrade'),
      ('voice_notes', 'note_id', 'note_id,created_at,title,transcript,duration_seconds,has_audio,mime_type,storage_path')
    ) as v(tbl, pk, cols)
  loop
    if jsonb_typeof(p_payload -> t.tbl) = 'array' and jsonb_array_length(p_payload -> t.tbl) > 0 then
      if t.tbl = 'urge_events' then
        select coalesce(
          jsonb_agg(
            case
              when jsonb_typeof(elem -> 'elo_credited') = 'boolean' then elem
              else elem || jsonb_build_object('elo_credited', false)
            end
          ),
          '[]'::jsonb
        ) into rows_json
        from jsonb_array_elements(p_payload -> t.tbl) elem;
      else
        rows_json := p_payload -> t.tbl;
      end if;

      select string_agg(format('%1$I = excluded.%1$I', c), ',') into sets
      from unnest(string_to_array(t.cols, ',')) c where c <> t.pk;
      execute format(
        'insert into public.%1$I (user_id,%2$s) select $1,%2$s from jsonb_populate_recordset(null::public.%1$I, $2) on conflict (user_id,%3$I) do update set %4$s',
        t.tbl, t.cols, t.pk, sets
      ) using uid, rows_json;
    end if;
  end loop;

  if jsonb_typeof(p_payload -> 'deleted_voice_note_ids') = 'array' then
    delete from public.voice_notes v
    where v.user_id = uid
      and v.note_id in (select jsonb_array_elements_text(p_payload -> 'deleted_voice_note_ids'));
  end if;

  if jsonb_typeof(p_payload -> 'leaderboard') = 'object' then
    insert into public.leaderboard_entries (user_id, display_name, elo, xp, level, streak)
    select uid, r.display_name, r.elo, r.xp, r.level, r.streak
    from jsonb_populate_record(null::public.leaderboard_entries, p_payload -> 'leaderboard') r
    on conflict (user_id) do update set
      display_name = excluded.display_name, elo = excluded.elo, xp = excluded.xp,
      level = excluded.level, streak = excluded.streak;
  else
    delete from public.leaderboard_entries where user_id = uid;
  end if;

  return jsonb_build_object('ok', true, 'rev', cur + 1);
end;
$$;
revoke all on function public.push_user_state(bigint, jsonb) from public, anon;
grant execute on function public.push_user_state(bigint, jsonb) to authenticated;

-- 20. Account deletion (every table above cascades from auth.users)
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  delete from auth.users where id = (select auth.uid());
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- 21. Daily AI allowance & tamper-proof fair-share token pool across 100 daily users
create table if not exists private.ai_config (
  id smallint primary key check (id = 1),
  pool_limit_tokens integer not null default 2500000 check (pool_limit_tokens >= 10000),
  target_users integer not null default 100 check (target_users >= 1),
  flamingo_daily_limit integer not null default 25 check (flamingo_daily_limit >= 1),
  comeback_daily_limit integer not null default 5 check (comeback_daily_limit >= 1),
  flamingo_reserve_tokens integer not null default 900 check (flamingo_reserve_tokens >= 100),
  comeback_reserve_tokens integer not null default 3800 check (comeback_reserve_tokens >= 500),
  updated_at timestamptz not null default timezone('utc', now())
);

insert into private.ai_config (id) values (1)
on conflict (id) do nothing;

create table if not exists private.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  calls integer not null default 0,
  primary key (user_id, day)
);
alter table private.ai_usage add column if not exists tokens_used integer not null default 0;
alter table private.ai_usage add column if not exists flamingo_calls integer not null default 0;
alter table private.ai_usage add column if not exists comeback_calls integer not null default 0;
alter table private.ai_usage add column if not exists updated_at timestamptz not null default timezone('utc', now());

create index if not exists idx_ai_usage_day on private.ai_usage (day);

create table if not exists private.ai_daily_pool (
  day date primary key,
  tokens_used integer not null default 0,
  requests integer not null default 0,
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists private.ai_reservations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  model text not null check (model in ('flamingo', 'comeback')),
  reserved_tokens integer not null check (reserved_tokens > 0),
  settled boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_ai_reservations_user_day on private.ai_reservations (user_id, day) where settled = false;
create index if not exists idx_ai_reservations_day on private.ai_reservations (day);

revoke all on table private.ai_config, private.ai_usage, private.ai_daily_pool, private.ai_reservations from public, anon, authenticated;
alter table private.ai_config enable row level security;
alter table private.ai_usage enable row level security;
alter table private.ai_daily_pool enable row level security;
alter table private.ai_reservations enable row level security;

create or replace function private.build_ai_quota_snapshot(
  p_user_id uuid,
  p_day date
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cfg private.ai_config%rowtype;
  v_pool_used integer := 0;
  v_active_users integer := 0;
  v_user_tokens integer := 0;
  v_base_share integer;
  v_pool_remaining integer;
  v_effective_limit integer;
  v_user_remaining integer;
  v_used_pct integer;
  v_rem_pct integer;
  v_reset_at timestamptz;
begin
  select * into v_cfg from private.ai_config where id = 1;
  if not found then
    v_cfg.pool_limit_tokens := 2500000;
    v_cfg.target_users := 100;
    v_cfg.flamingo_reserve_tokens := 900;
    v_cfg.comeback_reserve_tokens := 3800;
  end if;

  select coalesce(tokens_used, 0) into v_pool_used
  from private.ai_daily_pool where day = p_day;
  v_pool_used := coalesce(v_pool_used, 0);

  select count(*)::integer into v_active_users
  from private.ai_usage where day = p_day;
  v_active_users := coalesce(v_active_users, 0);

  select coalesce(u.tokens_used, 0) into v_user_tokens
  from private.ai_usage u
  where u.user_id = p_user_id and u.day = p_day;
  v_user_tokens := coalesce(v_user_tokens, 0);

  v_base_share := greatest(1000, floor(v_cfg.pool_limit_tokens::numeric / v_cfg.target_users)::integer);
  v_pool_remaining := greatest(0, v_cfg.pool_limit_tokens - v_pool_used);

  if v_pool_remaining <= 0 then
    v_effective_limit := v_user_tokens;
  elsif v_active_users > v_cfg.target_users then
    v_effective_limit := least(
      v_base_share,
      v_user_tokens + greatest(0, floor(v_pool_remaining::numeric / greatest(1, v_active_users))::integer)
    );
  else
    v_effective_limit := least(v_base_share, v_user_tokens + v_pool_remaining);
  end if;

  v_user_remaining := greatest(0, v_effective_limit - v_user_tokens);
  if v_base_share > 0 then
    v_used_pct := least(100, greatest(0, round((v_user_tokens::numeric / v_base_share::numeric) * 100)::integer));
  else
    v_used_pct := 100;
  end if;
  if v_pool_remaining < v_cfg.flamingo_reserve_tokens then
    v_rem_pct := 0;
    v_used_pct := 100;
  else
    v_rem_pct := greatest(0, least(100, 100 - v_used_pct));
  end if;

  v_reset_at := ((p_day + 1)::timestamp at time zone 'UTC');

  return jsonb_build_object(
    'day', to_char(p_day, 'YYYY-MM-DD'),
    'resetAt', to_char(v_reset_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'usedPercent', v_used_pct,
    'remainingPercent', v_rem_pct,
    'flamingoAvailable', v_pool_remaining >= v_cfg.flamingo_reserve_tokens and v_user_remaining >= v_cfg.flamingo_reserve_tokens,
    'comebackAvailable', v_pool_remaining >= v_cfg.comeback_reserve_tokens and v_user_remaining >= v_cfg.comeback_reserve_tokens,
    'poolExhausted', v_pool_remaining < v_cfg.flamingo_reserve_tokens
  );
end;
$$;
revoke all on function private.build_ai_quota_snapshot(uuid, date) from public, anon, authenticated;

create or replace function public.get_ai_quota_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  today date := (timezone('utc', now()))::date;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  return private.build_ai_quota_snapshot(uid, today);
end;
$$;
revoke all on function public.get_ai_quota_status() from public, anon;
grant execute on function public.get_ai_quota_status() to authenticated;

create or replace function public.reserve_ai_quota(
  p_model text default 'flamingo'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  today date := (timezone('utc', now()))::date;
  v_cfg private.ai_config%rowtype;
  v_model text := case when lower(coalesce(p_model, 'flamingo')) = 'comeback' then 'comeback' else 'flamingo' end;
  v_reserve integer;
  v_pool_used integer;
  v_active_users integer;
  v_user private.ai_usage%rowtype;
  v_base_share integer;
  v_pool_remaining integer;
  v_effective_limit integer;
  v_res_id uuid;
begin
  if uid is null then
    return jsonb_build_object('allowed', false, 'reason', 'unauthenticated');
  end if;

  select * into v_cfg from private.ai_config where id = 1;
  if not found then
    v_cfg.pool_limit_tokens := 2500000;
    v_cfg.target_users := 100;
    v_cfg.flamingo_reserve_tokens := 900;
    v_cfg.comeback_reserve_tokens := 3800;
  end if;

  v_reserve := case when v_model = 'comeback' then v_cfg.comeback_reserve_tokens else v_cfg.flamingo_reserve_tokens end;

  insert into private.ai_daily_pool (day, tokens_used, requests)
  values (today, 0, 0)
  on conflict (day) do nothing;

  select tokens_used into v_pool_used
  from private.ai_daily_pool where day = today for update;

  insert into private.ai_usage (user_id, day, calls, tokens_used, flamingo_calls, comeback_calls)
  values (uid, today, 0, 0, 0, 0)
  on conflict (user_id, day) do nothing;

  select * into v_user
  from private.ai_usage where user_id = uid and day = today for update;

  select count(*)::integer into v_active_users
  from private.ai_usage where day = today;

  v_base_share := greatest(1000, floor(v_cfg.pool_limit_tokens::numeric / v_cfg.target_users)::integer);
  v_pool_remaining := greatest(0, v_cfg.pool_limit_tokens - v_pool_used);

  if v_pool_remaining < v_reserve then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'pool_exhausted',
      'reservedTokens', 0,
      'quota', private.build_ai_quota_snapshot(uid, today)
    );
  end if;

  if v_active_users > v_cfg.target_users then
    v_effective_limit := least(
      v_base_share,
      v_user.tokens_used + greatest(0, floor(v_pool_remaining::numeric / greatest(1, v_active_users))::integer)
    );
  else
    v_effective_limit := least(v_base_share, v_user.tokens_used + v_pool_remaining);
  end if;

  if (v_effective_limit - v_user.tokens_used) < v_reserve then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'user_tokens',
      'reservedTokens', 0,
      'quota', private.build_ai_quota_snapshot(uid, today)
    );
  end if;

  update private.ai_usage set
    calls = calls + 1,
    tokens_used = tokens_used + v_reserve,
    flamingo_calls = flamingo_calls + case when v_model = 'flamingo' then 1 else 0 end,
    comeback_calls = comeback_calls + case when v_model = 'comeback' then 1 else 0 end,
    updated_at = timezone('utc', now())
  where user_id = uid and day = today;

  update private.ai_daily_pool set
    tokens_used = tokens_used + v_reserve,
    requests = requests + 1,
    updated_at = timezone('utc', now())
  where day = today;

  insert into private.ai_reservations (user_id, day, model, reserved_tokens)
  values (uid, today, v_model, v_reserve)
  returning id into v_res_id;

  delete from private.ai_reservations
  where user_id = uid and day < (today - 2);

  return jsonb_build_object(
    'allowed', true,
    'reservationId', v_res_id,
    'reservedTokens', v_reserve,
    'quota', private.build_ai_quota_snapshot(uid, today)
  );
end;
$$;
revoke all on function public.reserve_ai_quota(text) from public, anon;
grant execute on function public.reserve_ai_quota(text) to authenticated;

create or replace function public.settle_ai_quota(
  p_reservation_id uuid,
  p_actual_tokens integer default 0,
  p_failed boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  today date := (timezone('utc', now()))::date;
  v_res private.ai_reservations%rowtype;
  v_actual integer := greatest(0, least(30000, coalesce(p_actual_tokens, 0)));
  v_delta integer;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  if p_reservation_id is null then
    return private.build_ai_quota_snapshot(uid, today);
  end if;

  select * into v_res
  from private.ai_reservations
  where id = p_reservation_id and user_id = uid and settled = false
  for update;

  if not found then
    return private.build_ai_quota_snapshot(uid, today);
  end if;

  update private.ai_reservations set settled = true where id = v_res.id;

  perform 1 from private.ai_daily_pool where day = v_res.day for update;
  perform 1 from private.ai_usage where user_id = uid and day = v_res.day for update;

  if coalesce(p_failed, false) then
    update private.ai_usage set
      calls = greatest(0, calls - 1),
      tokens_used = greatest(0, tokens_used - v_res.reserved_tokens),
      flamingo_calls = greatest(0, flamingo_calls - case when v_res.model = 'flamingo' then 1 else 0 end),
      comeback_calls = greatest(0, comeback_calls - case when v_res.model = 'comeback' then 1 else 0 end),
      updated_at = timezone('utc', now())
    where user_id = uid and day = v_res.day;

    update private.ai_daily_pool set
      tokens_used = greatest(0, tokens_used - v_res.reserved_tokens),
      requests = greatest(0, requests - 1),
      updated_at = timezone('utc', now())
    where day = v_res.day;
  else
    v_delta := greatest(1, v_actual) - v_res.reserved_tokens;
    update private.ai_usage set
      tokens_used = greatest(0, tokens_used + v_delta),
      updated_at = timezone('utc', now())
    where user_id = uid and day = v_res.day;

    update private.ai_daily_pool set
      tokens_used = greatest(0, tokens_used + v_delta),
      updated_at = timezone('utc', now())
    where day = v_res.day;
  end if;

  return private.build_ai_quota_snapshot(uid, today);
end;
$$;
revoke all on function public.settle_ai_quota(uuid, integer, boolean) from public, anon;
grant execute on function public.settle_ai_quota(uuid, integer, boolean) to authenticated;

create or replace function public.consume_ai_quota()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  used integer;
  v_total_cap integer := 30;
begin
  if (select auth.uid()) is null then
    return false;
  end if;
  select (flamingo_daily_limit + comeback_daily_limit) into v_total_cap from private.ai_config where id = 1;
  v_total_cap := coalesce(v_total_cap, 30);

  insert into private.ai_usage as u (user_id, day, calls)
  values ((select auth.uid()), (timezone('utc', now()))::date, 1)
  on conflict (user_id, day) do update set calls = u.calls + 1, updated_at = timezone('utc', now())
  returning u.calls into used;
  return used <= v_total_cap;
end;
$$;
revoke all on function public.consume_ai_quota() from public, anon;
grant execute on function public.consume_ai_quota() to authenticated;

-- Keep public.profiles in Realtime so signed-in devices sync live
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'profiles'
  ) then
    alter publication supabase_realtime add table public.profiles;
  end if;
end
$$;

-- 20. Friend Duel Challenges (1v1 non-sensitive progress duels between accepted friends)
create table if not exists public.friend_duels (
  id uuid primary key default gen_random_uuid(),
  challenger_id uuid not null references auth.users (id) on delete cascade,
  opponent_id uuid not null references auth.users (id) on delete cascade,
  metric text not null check (metric in ('focus_minutes', 'streak_days', 'elo_gain')),
  title text not null check (char_length(trim(title)) between 1 and 60),
  duration_days integer not null check (duration_days in (1, 3, 7)),
  status text not null default 'pending' check (status in ('pending', 'active', 'completed', 'declined')),
  challenger_start numeric(10,2) not null default 0,
  challenger_current numeric(10,2) not null default 0,
  opponent_start numeric(10,2) not null default 0,
  opponent_current numeric(10,2) not null default 0,
  started_at timestamptz,
  ends_at timestamptz,
  winner_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint friend_duels_no_self check (challenger_id <> opponent_id)
);

create index if not exists idx_friend_duels_challenger on public.friend_duels (challenger_id, status, updated_at desc);
create index if not exists idx_friend_duels_opponent on public.friend_duels (opponent_id, status, updated_at desc);

drop trigger if exists trg_friend_duels_updated_at on public.friend_duels;
create trigger trg_friend_duels_updated_at
  before update on public.friend_duels
  for each row execute function public.set_updated_at();

create or replace function private.guard_friend_duel_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  if new.challenger_id <> old.challenger_id
     or new.opponent_id <> old.opponent_id
     or new.metric <> old.metric
     or new.title <> old.title
     or new.duration_days <> old.duration_days then
    raise exception 'Duel setup fields cannot be changed' using errcode = '42501';
  end if;

  if old.status = 'pending' then
    if uid <> old.opponent_id then
      raise exception 'Only the invited friend can respond to a duel' using errcode = '42501';
    end if;
    if new.status not in ('active', 'declined') then
      raise exception 'Invalid duel transition' using errcode = '22023';
    end if;
    if new.challenger_start <> old.challenger_start
       or new.challenger_current <> old.challenger_current then
      raise exception 'Cannot modify opponent score' using errcode = '42501';
    end if;
    if new.status = 'active' then
      new.started_at := coalesce(new.started_at, timezone('utc', now()));
      new.ends_at := new.started_at + make_interval(days => old.duration_days);
      new.opponent_current := new.opponent_start;
    end if;
    return new;
  end if;

  if old.status = 'active' then
    if uid = old.challenger_id then
      new.opponent_start := old.opponent_start;
      new.opponent_current := old.opponent_current;
      new.challenger_start := old.challenger_start;
    elsif uid = old.opponent_id then
      new.challenger_start := old.challenger_start;
      new.challenger_current := old.challenger_current;
      new.opponent_start := old.opponent_start;
    end if;
    new.started_at := old.started_at;
    new.ends_at := old.ends_at;
    if new.status <> 'active' then
      if new.status <> 'completed' or (old.ends_at is not null and timezone('utc', now()) < old.ends_at) then
        raise exception 'Active duels only complete after their timer ends' using errcode = '22023';
      end if;
    end if;
    return new;
  end if;

  raise exception 'Finished duels cannot be modified' using errcode = '42501';
end;
$$;
revoke all on function private.guard_friend_duel_update() from public, anon;
grant execute on function private.guard_friend_duel_update() to authenticated;

drop trigger if exists trg_friend_duels_guard on public.friend_duels;
create trigger trg_friend_duels_guard
  before update on public.friend_duels
  for each row execute function private.guard_friend_duel_update();

revoke all on public.friend_duels from anon, authenticated;
grant select, delete on public.friend_duels to authenticated;
grant insert (challenger_id, opponent_id, metric, title, duration_days, status, challenger_start, challenger_current)
  on public.friend_duels to authenticated;
grant update (status, challenger_current, opponent_start, opponent_current, started_at, ends_at, winner_id)
  on public.friend_duels to authenticated;

alter table public.friend_duels enable row level security;

drop policy if exists friend_duels_select_own on public.friend_duels;
drop policy if exists friend_duels_insert_friend on public.friend_duels;
drop policy if exists friend_duels_update_own on public.friend_duels;
drop policy if exists friend_duels_delete_own on public.friend_duels;

create policy friend_duels_select_own on public.friend_duels
  for select to authenticated
  using ((select auth.uid()) = challenger_id or (select auth.uid()) = opponent_id);

create policy friend_duels_insert_friend on public.friend_duels
  for insert to authenticated
  with check (
    (select auth.uid()) = challenger_id
    and status = 'pending'
    and not private.is_blocked_with(opponent_id)
    and exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and (
          (f.requester_id = challenger_id and f.addressee_id = opponent_id)
          or (f.requester_id = opponent_id and f.addressee_id = challenger_id)
        )
    )
  );

create policy friend_duels_update_own on public.friend_duels
  for update to authenticated
  using (
    ((select auth.uid()) = challenger_id or (select auth.uid()) = opponent_id)
    and not private.is_blocked_with(
      case when (select auth.uid()) = challenger_id then opponent_id else challenger_id end
    )
  )
  with check (
    (select auth.uid()) = challenger_id or (select auth.uid()) = opponent_id
  );

create policy friend_duels_delete_own on public.friend_duels
  for delete to authenticated
  using ((select auth.uid()) = challenger_id or (select auth.uid()) = opponent_id);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.friend_duels;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

-- 21. Web Push Subscriptions (owner-only RLS; server uses service_role to deliver pushes)
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) between 12 and 2048 and endpoint ~ '^https://'),
  p256dh text not null check (char_length(p256dh) between 20 and 256),
  auth text not null check (char_length(auth) between 8 and 128),
  user_agent text not null default '' check (char_length(user_agent) <= 240),
  timezone text not null default 'UTC' check (char_length(timezone) between 1 and 80),
  reminders_enabled boolean not null default false,
  morning_time text not null default '07:30' check (morning_time ~ '^\d{2}:\d{2}$'),
  evening_enabled boolean not null default true,
  evening_time text not null default '21:30' check (evening_time ~ '^\d{2}:\d{2}$'),
  last_morning_sent_date text,
  last_evening_sent_date text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_push_subs_user on public.push_subscriptions (user_id);
create index if not exists idx_push_subs_reminders on public.push_subscriptions (reminders_enabled) where reminders_enabled = true;

drop trigger if exists trg_push_subs_updated_at on public.push_subscriptions;
create trigger trg_push_subs_updated_at
  before update on public.push_subscriptions
  for each row execute function public.set_updated_at();

revoke all on public.push_subscriptions from anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated;

alter table public.push_subscriptions enable row level security;

drop policy if exists push_subs_select_own on public.push_subscriptions;
drop policy if exists push_subs_insert_own on public.push_subscriptions;
drop policy if exists push_subs_update_own on public.push_subscriptions;
drop policy if exists push_subs_delete_own on public.push_subscriptions;

create policy push_subs_select_own on public.push_subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy push_subs_insert_own on public.push_subscriptions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy push_subs_update_own on public.push_subscriptions
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy push_subs_delete_own on public.push_subscriptions
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Tell the REST API about new functions and columns right away
notify pgrst, 'reload schema';
