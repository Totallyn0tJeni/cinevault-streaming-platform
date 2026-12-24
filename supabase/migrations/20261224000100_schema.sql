-- CineVault schema. Every table hangs off profiles, and every profile hangs off
-- one auth.users account.

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 30),
  avatar text not null default 'ember' check (char_length(avatar) between 1 and 40),
  created_at timestamptz not null default now()
);
create index profiles_account_id_idx on public.profiles (account_id);

create table public.watchlists (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  tmdb_id integer not null check (tmdb_id > 0),
  media_type text not null check (media_type in ('movie', 'tv')),
  created_at timestamptz not null default now(),
  unique (profile_id, tmdb_id, media_type)
);

create table public.watch_history (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  tmdb_id integer not null check (tmdb_id > 0),
  media_type text not null check (media_type in ('movie', 'tv')),
  watched_at timestamptz not null default now(),
  -- Seconds actually played in this viewing session, not the title's runtime.
  duration_seconds integer not null default 0 check (duration_seconds >= 0)
);
create index watch_history_profile_watched_idx
  on public.watch_history (profile_id, watched_at desc);

create table public.playback_progress (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  tmdb_id integer not null check (tmdb_id > 0),
  media_type text not null check (media_type in ('movie', 'tv')),
  -- Movies use 0/0. NULLs would defeat the unique constraint below.
  season integer not null default 0 check (season >= 0),
  episode integer not null default 0 check (episode >= 0),
  position_seconds integer not null default 0 check (position_seconds >= 0),
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  updated_at timestamptz not null default now(),
  unique (profile_id, tmdb_id, media_type, season, episode)
);
create index playback_progress_profile_updated_idx
  on public.playback_progress (profile_id, updated_at desc);

create table public.ratings (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  tmdb_id integer not null check (tmdb_id > 0),
  media_type text not null check (media_type in ('movie', 'tv')),
  rating smallint not null check (rating in (-1, 1)),
  created_at timestamptz not null default now(),
  unique (profile_id, tmdb_id, media_type)
);

-- At most five profiles per account. The advisory lock serialises concurrent
-- inserts for the same account so two requests cannot both see four rows.
create function public.enforce_profile_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.account_id::text));
  if (select count(*) from public.profiles where account_id = new.account_id) >= 5 then
    raise exception 'An account can have at most 5 profiles' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger profiles_limit
  before insert on public.profiles
  for each row execute function public.enforce_profile_limit();
