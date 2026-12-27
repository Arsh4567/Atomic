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
