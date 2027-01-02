-- STREAMFLIX Friends, Private Messaging, Group Chat & Group Movie Voting Migration
-- Run this script in your Supabase project's SQL Editor.

-- Ensure pgcrypto / gen_random_uuid is available
create extension if not exists pgcrypto;

-- Reuse or create updated_at trigger helper
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- =====================================================================
-- 1. USER PROFILES (public searchable usernames, avatars, online status)
-- =====================================================================
create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  username      text not null check (char_length(trim(username)) between 3 and 32),
  display_name  text default '' check (char_length(display_name) <= 60),
  avatar_url    text default '',
  is_online     boolean not null default false,
  last_seen_at  timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create unique index if not exists profiles_username_lower_idx
  on public.profiles (lower(trim(username)));

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Auto-create profile when a new user signs up
create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_username text;
  candidate text;
  suffix integer := 0;
begin
  base_username := regexp_replace(
    lower(coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'username'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'user'
    )),
    '[^a-z0-9_]',
    '',
    'g'
  );

  if char_length(base_username) < 3 then
    base_username := base_username || 'user';
  end if;

  base_username := left(base_username, 24);
  candidate := base_username;

  while exists (select 1 from public.profiles where lower(username) = lower(candidate)) loop
    suffix := suffix + 1;
    candidate := left(base_username, 20) || suffix::text;
  end loop;

  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id,
    candidate,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), candidate),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', '')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute function public.handle_new_user_profile();

-- Backfill profiles for any already-registered users
insert into public.profiles (id, username, display_name, avatar_url)
select
  u.id,
  left(
    case
      when char_length(regexp_replace(lower(split_part(coalesce(u.email, 'user'), '@', 1)), '[^a-z0-9_]', '', 'g')) < 3
        then 'user_' || left(u.id::text, 6)
      else regexp_replace(lower(split_part(coalesce(u.email, 'user'), '@', 1)), '[^a-z0-9_]', '', 'g') || '_' || left(u.id::text, 4)
    end,
    32
  ),
  coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(u.email, 'User'), '@', 1)),
  coalesce(u.raw_user_meta_data ->> 'avatar_url', '')
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;

-- =====================================================================
-- 2. FRIENDSHIPS
-- =====================================================================
create table if not exists public.friendships (
  id            uuid primary key default gen_random_uuid(),
  requester_id  uuid not null references public.profiles(id) on delete cascade,
  addressee_id  uuid not null references public.profiles(id) on delete cascade,
  status        text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint friendships_no_self check (requester_id <> addressee_id)
);

-- Prevent duplicate friend requests in either direction
create unique index if not exists friendships_pair_unique_idx
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create index if not exists friendships_requester_idx on public.friendships (requester_id);
create index if not exists friendships_addressee_idx on public.friendships (addressee_id);

drop trigger if exists trg_friendships_updated_at on public.friendships;
create trigger trg_friendships_updated_at
  before update on public.friendships
  for each row execute function public.set_updated_at();

-- Helper: check if two users are accepted friends
create or replace function public.are_friends(user_a uuid, user_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and least(f.requester_id, f.addressee_id) = least(user_a, user_b)
      and greatest(f.requester_id, f.addressee_id) = greatest(user_a, user_b)
  );
$$;

-- =====================================================================
-- 3. PRIVATE DIRECT MESSAGES (accepted friends only)
-- =====================================================================
create table if not exists public.direct_messages (
  id            uuid primary key default gen_random_uuid(),
  sender_id     uuid not null references public.profiles(id) on delete cascade,
  recipient_id  uuid not null references public.profiles(id) on delete cascade,
  content       text not null check (char_length(trim(content)) between 1 and 2000),
  read_at       timestamptz,
  created_at    timestamptz not null default now(),
  constraint dm_no_self check (sender_id <> recipient_id)
);

create index if not exists dm_pair_created_idx
  on public.direct_messages (least(sender_id, recipient_id), greatest(sender_id, recipient_id), created_at asc);

create index if not exists dm_recipient_unread_idx
  on public.direct_messages (recipient_id, read_at)
  where read_at is null;

-- =====================================================================
-- 4. MOVIE GROUPS, MEMBERS & GROUP MESSAGES
-- =====================================================================
create table if not exists public.movie_groups (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(trim(name)) between 1 and 80),
  description   text default '' check (char_length(description) <= 300),
  avatar_url    text default '',
  created_by    uuid not null references public.profiles(id) on delete cascade,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

drop trigger if exists trg_movie_groups_updated_at on public.movie_groups;
create trigger trg_movie_groups_updated_at
  before update on public.movie_groups
  for each row execute function public.set_updated_at();

create table if not exists public.group_members (
  id            uuid primary key default gen_random_uuid(),
  group_id      uuid not null references public.movie_groups(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  role          text not null default 'member' check (role in ('admin', 'member')),
  last_read_at  timestamptz not null default now(),
  joined_at     timestamptz not null default now(),
  unique (group_id, user_id)
);

create index if not exists group_members_user_idx on public.group_members (user_id);
create index if not exists group_members_group_idx on public.group_members (group_id);

-- Helper: check group membership / admin status without RLS recursion
create or replace function public.is_group_member(p_group_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.group_members gm
    where gm.group_id = p_group_id and gm.user_id = p_user_id
  );
$$;

create or replace function public.is_group_admin(p_group_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.group_members gm
    where gm.group_id = p_group_id
      and gm.user_id = p_user_id
      and gm.role = 'admin'
  ) or exists (
    select 1 from public.movie_groups g
    where g.id = p_group_id and g.created_by = p_user_id
  );
$$;

create table if not exists public.group_messages (
  id            uuid primary key default gen_random_uuid(),
  group_id      uuid not null references public.movie_groups(id) on delete cascade,
  sender_id     uuid not null references public.profiles(id) on delete cascade,
  content       text not null check (char_length(trim(content)) between 1 and 2000),
  message_type  text not null default 'text'
    check (message_type in ('text', 'poll_created', 'winner', 'tie', 'watching', 'system')),
  metadata      jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);

create index if not exists group_messages_group_created_idx
  on public.group_messages (group_id, created_at asc);

-- =====================================================================
-- 5. GROUP MOVIE POLLS, OPTIONS & VOTES
-- =====================================================================
create table if not exists public.group_polls (
  id                uuid primary key default gen_random_uuid(),
  group_id          uuid not null references public.movie_groups(id) on delete cascade,
  created_by        uuid not null references public.profiles(id) on delete cascade,
  title             text not null check (char_length(trim(title)) between 1 and 120),
  deadline          timestamptz,
  status            text not null default 'open' check (status in ('open', 'closed', 'tie')),
  winning_option_id uuid,
  parent_poll_id    uuid references public.group_polls(id) on delete set null,
  announced_at      timestamptz,
  created_at        timestamptz not null default now()
);

create index if not exists group_polls_group_idx
  on public.group_polls (group_id, created_at desc);

create table if not exists public.group_poll_options (
  id            uuid primary key default gen_random_uuid(),
  poll_id       uuid not null references public.group_polls(id) on delete cascade,
  tmdb_id       integer,
  title         text not null,
  poster_url    text default '',
  genre         text default '',
  release_year  text default 'N/A',
  rating        text default '0.0',
  overview      text default '',
  added_at      timestamptz not null default now()
);

create index if not exists group_poll_options_poll_idx
  on public.group_poll_options (poll_id);

-- Prevent duplicate votes: exactly ONE vote per user per poll
create table if not exists public.group_poll_votes (
  id            uuid primary key default gen_random_uuid(),
  poll_id       uuid not null references public.group_polls(id) on delete cascade,
  option_id     uuid not null references public.group_poll_options(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (poll_id, user_id)
);

create index if not exists group_poll_votes_poll_idx on public.group_poll_votes (poll_id);
create index if not exists group_poll_votes_user_idx on public.group_poll_votes (user_id);

drop trigger if exists trg_group_poll_votes_updated_at on public.group_poll_votes;
create trigger trg_group_poll_votes_updated_at
  before update on public.group_poll_votes
  for each row execute function public.set_updated_at();

-- =====================================================================
-- 6. WATCHED MOVIES & POST-WATCH GROUP DISCUSSIONS
-- =====================================================================
create table if not exists public.watched_movies (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  group_id      uuid references public.movie_groups(id) on delete set null,
  poll_id       uuid references public.group_polls(id) on delete set null,
  tmdb_id       integer,
  media_key     text not null,
  title         text not null,
  poster_url    text default '',
  genre         text default '',
  release_year  text default 'N/A',
  rating        text default '0.0',
  watched_at    timestamptz not null default now(),
  unique (user_id, media_key)
);

create index if not exists watched_movies_user_idx on public.watched_movies (user_id, watched_at desc);

create table if not exists public.group_movie_discussions (
  id            uuid primary key default gen_random_uuid(),
  group_id      uuid not null references public.movie_groups(id) on delete cascade,
  poll_id       uuid not null references public.group_polls(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  rating        integer check (rating between 1 and 10),
  comment       text not null check (char_length(trim(comment)) between 1 and 1000),
  created_at    timestamptz not null default now()
);

create index if not exists group_discussions_poll_idx
  on public.group_movie_discussions (poll_id, created_at asc);

-- =====================================================================
-- 7. RPC FUNCTIONS (backend-validated atomic actions)
-- =====================================================================

-- Create a group and invite accepted friends in one atomic transaction
create or replace function public.create_group_with_members(
  p_name text,
  p_description text default '',
  p_avatar_url text default '',
  p_member_ids uuid[] default '{}'
)
returns public.movie_groups
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_group public.movie_groups;
  v_friend_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if char_length(trim(coalesce(p_name, ''))) = 0 then
    raise exception 'Group name is required';
  end if;

  insert into public.movie_groups (name, description, avatar_url, created_by)
  values (trim(p_name), coalesce(trim(p_description), ''), coalesce(p_avatar_url, ''), v_user_id)
  returning * into v_group;

  insert into public.group_members (group_id, user_id, role)
  values (v_group.id, v_user_id, 'admin');

  foreach v_friend_id in array coalesce(p_member_ids, '{}') loop
    if v_friend_id <> v_user_id and public.are_friends(v_user_id, v_friend_id) then
      insert into public.group_members (group_id, user_id, role)
      values (v_group.id, v_friend_id, 'member')
      on conflict (group_id, user_id) do nothing;
    end if;
  end loop;

  insert into public.group_messages (group_id, sender_id, content, message_type)
  values (v_group.id, v_user_id, 'Created the group "' || v_group.name || '". Start chatting or create a movie poll!', 'system');

  return v_group;
end;
$$;

-- Close a poll (creator anytime, or any group member after deadline expires)
-- Automatically computes winner or tie and posts announcement in group chat
create or replace function public.close_group_poll(p_poll_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_poll public.group_polls;
  v_max_votes integer := 0;
  v_top_count integer := 0;
  v_winner record;
  v_tied_titles text;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select * into v_poll from public.group_polls where id = p_poll_id for update;
  if not found then
    raise exception 'Poll not found';
  end if;

  if not public.is_group_member(v_poll.group_id, v_user_id) then
    raise exception 'Only group members can close this poll';
  end if;

  if v_poll.status <> 'open' then
    return jsonb_build_object('status', v_poll.status, 'winning_option_id', v_poll.winning_option_id);
  end if;

  -- Only poll creator/admin can close early; anyone in group can close once deadline passed
  if v_poll.created_by <> v_user_id
     and not public.is_group_admin(v_poll.group_id, v_user_id)
     and (v_poll.deadline is null or v_poll.deadline > now()) then
    raise exception 'Only the poll creator or group admin can close before the deadline';
  end if;

  select coalesce(max(vote_cnt), 0) into v_max_votes
  from (
    select count(*) as vote_cnt
    from public.group_poll_votes
    where poll_id = p_poll_id
    group by option_id
  ) counts;

  if v_max_votes = 0 then
    update public.group_polls
       set status = 'tie', announced_at = now()
     where id = p_poll_id;

    insert into public.group_messages (group_id, sender_id, content, message_type, metadata)
    values (
      v_poll.group_id,
      v_user_id,
      'Poll "' || v_poll.title || '" closed with no votes. Start a new vote to pick a movie!',
      'tie',
      jsonb_build_object('poll_id', p_poll_id, 'reason', 'no_votes')
    );

    return jsonb_build_object('status', 'tie', 'max_votes', 0);
  end if;

  select count(*) into v_top_count
  from (
    select option_id, count(*) as vote_cnt
    from public.group_poll_votes
    where poll_id = p_poll_id
    group by option_id
    having count(*) = v_max_votes
  ) leaders;

  if v_top_count > 1 then
    select string_agg(o.title, ', ' order by o.title) into v_tied_titles
    from public.group_poll_options o
    where o.poll_id = p_poll_id
      and o.id in (
        select option_id
        from public.group_poll_votes
        where poll_id = p_poll_id
        group by option_id
        having count(*) = v_max_votes
      );

    update public.group_polls
       set status = 'tie', announced_at = now()
     where id = p_poll_id;

    insert into public.group_messages (group_id, sender_id, content, message_type, metadata)
    values (
      v_poll.group_id,
      v_user_id,
      'It''s a tie in "' || v_poll.title || '" (' || v_max_votes || ' votes each): ' || coalesce(v_tied_titles, 'Multiple movies') || '. Start a deciding tie-breaker vote!',
      'tie',
      jsonb_build_object('poll_id', p_poll_id, 'max_votes', v_max_votes)
    );

    return jsonb_build_object('status', 'tie', 'max_votes', v_max_votes, 'tied_titles', v_tied_titles);
  end if;

  -- Single clear winner
  select o.* into v_winner
  from public.group_poll_options o
  join (
    select option_id, count(*) as vote_cnt
    from public.group_poll_votes
    where poll_id = p_poll_id
    group by option_id
    order by vote_cnt desc
    limit 1
  ) top_opt on top_opt.option_id = o.id;

  update public.group_polls
     set status = 'closed',
         winning_option_id = v_winner.id,
         announced_at = now()
   where id = p_poll_id;

  insert into public.group_messages (group_id, sender_id, content, message_type, metadata)
  values (
    v_poll.group_id,
    v_user_id,
    'Winner for "' || v_poll.title || '": ' || v_winner.title || ' (' || v_max_votes || ' votes)!',
    'winner',
    jsonb_build_object(
      'poll_id', p_poll_id,
      'option_id', v_winner.id,
      'title', v_winner.title,
      'poster_url', v_winner.poster_url,
      'release_year', v_winner.release_year,
      'rating', v_winner.rating,
      'votes', v_max_votes
    )
  );

  return jsonb_build_object(
    'status', 'closed',
    'winning_option_id', v_winner.id,
    'title', v_winner.title,
    'max_votes', v_max_votes
  );
end;
$$;

-- Announce "We're Watching This Movie!" in group chat
create or replace function public.announce_watching_movie(p_poll_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_poll public.group_polls;
  v_opt public.group_poll_options;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select * into v_poll from public.group_polls where id = p_poll_id;
  if not found or v_poll.winning_option_id is null then
    raise exception 'Winning movie not found for this poll';
  end if;

  if not public.is_group_member(v_poll.group_id, v_user_id) then
    raise exception 'Only group members can announce this movie';
  end if;

  select * into v_opt from public.group_poll_options where id = v_poll.winning_option_id;

  insert into public.group_messages (group_id, sender_id, content, message_type, metadata)
  values (
    v_poll.group_id,
    v_user_id,
    'We''re Watching This Movie: ' || v_opt.title || '! Grab your popcorn 🍿',
    'watching',
    jsonb_build_object('poll_id', p_poll_id, 'title', v_opt.title, 'poster_url', v_opt.poster_url)
  );
end;
$$;

-- =====================================================================
-- 8. GRANTS
-- =====================================================================
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.friendships to authenticated;
grant select, insert, update on public.direct_messages to authenticated;
grant select, insert, update, delete on public.movie_groups to authenticated;
grant select, insert, update, delete on public.group_members to authenticated;
grant select, insert on public.group_messages to authenticated;
grant select, insert, update, delete on public.group_polls to authenticated;
grant select, insert, delete on public.group_poll_options to authenticated;
grant select, insert, update, delete on public.group_poll_votes to authenticated;
grant select, insert, delete on public.watched_movies to authenticated;
grant select, insert, delete on public.group_movie_discussions to authenticated;

grant execute on function public.are_friends(uuid, uuid) to authenticated;
grant execute on function public.is_group_member(uuid, uuid) to authenticated;
grant execute on function public.is_group_admin(uuid, uuid) to authenticated;
grant execute on function public.create_group_with_members(text, text, text, uuid[]) to authenticated;
grant execute on function public.close_group_poll(uuid) to authenticated;
grant execute on function public.announce_watching_movie(uuid) to authenticated;

-- =====================================================================
-- 9. ROW-LEVEL SECURITY (RLS)
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.direct_messages enable row level security;
alter table public.movie_groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_messages enable row level security;
alter table public.group_polls enable row level security;
alter table public.group_poll_options enable row level security;
alter table public.group_poll_votes enable row level security;
alter table public.watched_movies enable row level security;
alter table public.group_movie_discussions enable row level security;

-- PROFILES
drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- FRIENDSHIPS
drop policy if exists "friendships_select_participant" on public.friendships;
create policy "friendships_select_participant"
  on public.friendships for select
  to authenticated
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

drop policy if exists "friendships_insert_requester" on public.friendships;
create policy "friendships_insert_requester"
  on public.friendships for insert
  to authenticated
  with check (auth.uid() = requester_id and status = 'pending');

drop policy if exists "friendships_update_addressee" on public.friendships;
create policy "friendships_update_addressee"
  on public.friendships for update
  to authenticated
  using (auth.uid() = addressee_id)
  with check (auth.uid() = addressee_id and status in ('accepted', 'rejected'));

drop policy if exists "friendships_delete_participant" on public.friendships;
create policy "friendships_delete_participant"
  on public.friendships for delete
  to authenticated
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

-- DIRECT MESSAGES (accepted friends ONLY)
drop policy if exists "dm_select_participant_friends" on public.direct_messages;
create policy "dm_select_participant_friends"
  on public.direct_messages for select
  to authenticated
  using (auth.uid() = sender_id or auth.uid() = recipient_id);

drop policy if exists "dm_insert_accepted_friends_only" on public.direct_messages;
create policy "dm_insert_accepted_friends_only"
  on public.direct_messages for insert
  to authenticated
  with check (
    auth.uid() = sender_id
    and public.are_friends(sender_id, recipient_id)
  );

drop policy if exists "dm_update_mark_read" on public.direct_messages;
create policy "dm_update_mark_read"
  on public.direct_messages for update
  to authenticated
  using (auth.uid() = recipient_id)
  with check (auth.uid() = recipient_id);

-- MOVIE GROUPS
drop policy if exists "groups_select_member" on public.movie_groups;
create policy "groups_select_member"
  on public.movie_groups for select
  to authenticated
  using (created_by = auth.uid() or public.is_group_member(id, auth.uid()));

drop policy if exists "groups_insert_creator" on public.movie_groups;
create policy "groups_insert_creator"
  on public.movie_groups for insert
  to authenticated
  with check (created_by = auth.uid());

drop policy if exists "groups_update_admin" on public.movie_groups;
create policy "groups_update_admin"
  on public.movie_groups for update
  to authenticated
  using (public.is_group_admin(id, auth.uid()));

drop policy if exists "groups_delete_creator" on public.movie_groups;
create policy "groups_delete_creator"
  on public.movie_groups for delete
  to authenticated
  using (created_by = auth.uid());

-- GROUP MEMBERS (only accepted friends can be added by admin)
drop policy if exists "group_members_select_member" on public.group_members;
create policy "group_members_select_member"
  on public.group_members for select
  to authenticated
  using (user_id = auth.uid() or public.is_group_member(group_id, auth.uid()));

drop policy if exists "group_members_insert_admin_friend" on public.group_members;
create policy "group_members_insert_admin_friend"
  on public.group_members for insert
  to authenticated
  with check (
    public.is_group_admin(group_id, auth.uid())
    and (user_id = auth.uid() or public.are_friends(auth.uid(), user_id))
  );

drop policy if exists "group_members_update_own_read" on public.group_members;
create policy "group_members_update_own_read"
  on public.group_members for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "group_members_delete_admin_or_self" on public.group_members;
create policy "group_members_delete_admin_or_self"
  on public.group_members for delete
  to authenticated
  using (user_id = auth.uid() or public.is_group_admin(group_id, auth.uid()));

-- GROUP MESSAGES (group members ONLY)
drop policy if exists "group_messages_select_member" on public.group_messages;
create policy "group_messages_select_member"
  on public.group_messages for select
  to authenticated
  using (public.is_group_member(group_id, auth.uid()));

drop policy if exists "group_messages_insert_member" on public.group_messages;
create policy "group_messages_insert_member"
  on public.group_messages for insert
  to authenticated
  with check (
    sender_id = auth.uid()
    and public.is_group_member(group_id, auth.uid())
  );

-- GROUP POLLS
drop policy if exists "group_polls_select_member" on public.group_polls;
create policy "group_polls_select_member"
  on public.group_polls for select
  to authenticated
  using (public.is_group_member(group_id, auth.uid()));

drop policy if exists "group_polls_insert_member" on public.group_polls;
create policy "group_polls_insert_member"
  on public.group_polls for insert
  to authenticated
  with check (
    created_by = auth.uid()
    and public.is_group_member(group_id, auth.uid())
  );

drop policy if exists "group_polls_update_creator_or_admin" on public.group_polls;
create policy "group_polls_update_creator_or_admin"
  on public.group_polls for update
  to authenticated
  using (
    created_by = auth.uid()
    or public.is_group_admin(group_id, auth.uid())
  );

-- GROUP POLL OPTIONS
drop policy if exists "group_poll_options_select_member" on public.group_poll_options;
create policy "group_poll_options_select_member"
  on public.group_poll_options for select
  to authenticated
  using (
    exists (
      select 1 from public.group_polls p
      where p.id = poll_id and public.is_group_member(p.group_id, auth.uid())
    )
  );

drop policy if exists "group_poll_options_insert_creator" on public.group_poll_options;
create policy "group_poll_options_insert_creator"
  on public.group_poll_options for insert
  to authenticated
  with check (
    exists (
      select 1 from public.group_polls p
      where p.id = poll_id
        and public.is_group_member(p.group_id, auth.uid())
        and p.status = 'open'
    )
  );

-- GROUP POLL VOTES (1 vote per user, changeable before poll closes/deadline)
drop policy if exists "group_poll_votes_select_member" on public.group_poll_votes;
create policy "group_poll_votes_select_member"
  on public.group_poll_votes for select
  to authenticated
  using (
    exists (
      select 1 from public.group_polls p
      where p.id = poll_id and public.is_group_member(p.group_id, auth.uid())
    )
  );

drop policy if exists "group_poll_votes_insert_member_open" on public.group_poll_votes;
create policy "group_poll_votes_insert_member_open"
  on public.group_poll_votes for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.group_polls p
      where p.id = poll_id
        and public.is_group_member(p.group_id, auth.uid())
        and p.status = 'open'
        and (p.deadline is null or p.deadline > now())
    )
  );

drop policy if exists "group_poll_votes_update_own_open" on public.group_poll_votes;
create policy "group_poll_votes_update_own_open"
  on public.group_poll_votes for update
  to authenticated
  using (
    user_id = auth.uid()
    and exists (
      select 1 from public.group_polls p
      where p.id = poll_id
        and p.status = 'open'
        and (p.deadline is null or p.deadline > now())
    )
  )
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.group_polls p
      where p.id = poll_id
        and p.status = 'open'
        and (p.deadline is null or p.deadline > now())
    )
  );

drop policy if exists "group_poll_votes_delete_own_open" on public.group_poll_votes;
create policy "group_poll_votes_delete_own_open"
  on public.group_poll_votes for delete
  to authenticated
  using (user_id = auth.uid());

-- WATCHED MOVIES
drop policy if exists "watched_movies_select_own" on public.watched_movies;
create policy "watched_movies_select_own"
  on public.watched_movies for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "watched_movies_insert_own" on public.watched_movies;
create policy "watched_movies_insert_own"
  on public.watched_movies for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "watched_movies_delete_own" on public.watched_movies;
create policy "watched_movies_delete_own"
  on public.watched_movies for delete
  to authenticated
  using (user_id = auth.uid());

-- GROUP MOVIE DISCUSSIONS
drop policy if exists "group_discussions_select_member" on public.group_movie_discussions;
create policy "group_discussions_select_member"
  on public.group_movie_discussions for select
  to authenticated
  using (public.is_group_member(group_id, auth.uid()));

drop policy if exists "group_discussions_insert_member" on public.group_movie_discussions;
create policy "group_discussions_insert_member"
  on public.group_movie_discussions for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and public.is_group_member(group_id, auth.uid())
  );

drop policy if exists "group_discussions_delete_own" on public.group_movie_discussions;
create policy "group_discussions_delete_own"
  on public.group_movie_discussions for delete
  to authenticated
  using (user_id = auth.uid());

-- =====================================================================
-- 10. ENABLE SUPABASE REALTIME FOR SOCIAL TABLES
-- =====================================================================
do $$
begin
  alter publication supabase_realtime add table public.friendships;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.direct_messages;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.group_members;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.group_messages;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.group_polls;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.group_poll_votes;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.group_movie_discussions;
exception when duplicate_object then null;
end $$;
