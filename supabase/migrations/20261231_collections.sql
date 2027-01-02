-- STREAMFLIX Custom Collections Migration
-- Run this script in your Supabase project's SQL Editor.

-- 1. Collections table
create table if not exists public.collections (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  owner_name  text default '',
  name        text not null check (char_length(trim(name)) between 1 and 80),
  description text default '' check (char_length(description) <= 300),
  is_public   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Prevent duplicate collection names per user (case-insensitive)
create unique index if not exists collections_user_name_idx
  on public.collections (user_id, lower(trim(name)));

-- Fast lookup indexes
create index if not exists collections_user_id_idx
  on public.collections (user_id);

create index if not exists collections_public_idx
  on public.collections (is_public, updated_at desc)
  where is_public = true;

-- 2. Collection items (join + lightweight TMDB snapshot)
create table if not exists public.collection_items (
  id            uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.collections(id) on delete cascade,
  media_key     text not null,                -- matches app movie.id (e.g. '157336' or 'tv-71446')
  tmdb_id       integer,                      -- numeric TMDB ID for trailer/cast fetches
  media_type    text not null default 'movie' check (media_type in ('movie', 'tv')),
  title         text not null,
  poster_url    text default '',
  genre         text default '',
  release_year  text default 'N/A',
  rating        text default '0.0',
  position      integer not null default 0,
  added_at      timestamptz not null default now()
);

-- Prevent adding the same movie/show twice to the same collection
create unique index if not exists collection_items_unique_idx
  on public.collection_items (collection_id, media_key);

create index if not exists collection_items_collection_idx
  on public.collection_items (collection_id, position asc, added_at desc);

-- 3. Auto-update updated_at on collections
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_collections_updated_at on public.collections;
create trigger trg_collections_updated_at
  before update on public.collections
  for each row execute function public.set_updated_at();

-- Touch parent collection.updated_at when items are added/removed
create or replace function public.touch_parent_collection()
returns trigger language plpgsql as $$
begin
  update public.collections
     set updated_at = now()
   where id = coalesce(new.collection_id, old.collection_id);
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_collection_items_touch on public.collection_items;
create trigger trg_collection_items_touch
  after insert or delete on public.collection_items
  for each row execute function public.touch_parent_collection();

-- 4. Grants (Postgres checks role grants before RLS policies)
grant select on public.collections to anon;
grant select on public.collection_items to anon;
grant select, insert, update, delete on public.collections to authenticated;
grant select, insert, update, delete on public.collection_items to authenticated;

-- 5. Row-Level Security (RLS)
alter table public.collections enable row level security;
alter table public.collection_items enable row level security;

-- COLLECTIONS policies
drop policy if exists "collections_select_public_or_owner" on public.collections;
create policy "collections_select_public_or_owner"
  on public.collections for select
  using (is_public = true or auth.uid() = user_id);

drop policy if exists "collections_insert_owner" on public.collections;
create policy "collections_insert_owner"
  on public.collections for insert
  with check (auth.uid() = user_id);

drop policy if exists "collections_update_owner" on public.collections;
create policy "collections_update_owner"
  on public.collections for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "collections_delete_owner" on public.collections;
create policy "collections_delete_owner"
  on public.collections for delete
  using (auth.uid() = user_id);

-- COLLECTION ITEMS policies (inherit visibility & ownership from parent collection)
drop policy if exists "collection_items_select_visible" on public.collection_items;
create policy "collection_items_select_visible"
  on public.collection_items for select
  using (
    exists (
      select 1 from public.collections c
      where c.id = collection_id
        and (c.is_public = true or c.user_id = auth.uid())
    )
  );

drop policy if exists "collection_items_insert_owner" on public.collection_items;
create policy "collection_items_insert_owner"
  on public.collection_items for insert
  with check (
    exists (
      select 1 from public.collections c
      where c.id = collection_id
        and c.user_id = auth.uid()
    )
  );

drop policy if exists "collection_items_update_owner" on public.collection_items;
create policy "collection_items_update_owner"
  on public.collection_items for update
  using (
    exists (
      select 1 from public.collections c
      where c.id = collection_id
        and c.user_id = auth.uid()
    )
  );

drop policy if exists "collection_items_delete_owner" on public.collection_items;
create policy "collection_items_delete_owner"
  on public.collection_items for delete
  using (
    exists (
      select 1 from public.collections c
      where c.id = collection_id
        and c.user_id = auth.uid()
    )
  );
