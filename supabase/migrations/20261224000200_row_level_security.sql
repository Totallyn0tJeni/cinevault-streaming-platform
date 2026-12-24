-- Row Level Security: a signed-in account can only touch rows belonging to its
-- own profiles. Anonymous visitors have no table access at all.

revoke all on public.profiles, public.watchlists, public.watch_history,
  public.playback_progress, public.ratings from anon;
grant select, insert, update, delete on public.profiles, public.watchlists,
  public.watch_history, public.playback_progress, public.ratings to authenticated;

alter table public.profiles enable row level security;
alter table public.watchlists enable row level security;
alter table public.watch_history enable row level security;
alter table public.playback_progress enable row level security;
alter table public.ratings enable row level security;

-- `using` decides which existing rows are visible or changeable; `with check`
-- stops a row being written into, or moved to, somebody else's account.
create policy "Accounts manage their own profiles" on public.profiles
  for all to authenticated
  using (account_id = (select auth.uid()))
  with check (account_id = (select auth.uid()));

create policy "Accounts manage their own watchlists" on public.watchlists
  for all to authenticated
  using (profile_id in (select id from public.profiles where account_id = (select auth.uid())))
  with check (profile_id in (select id from public.profiles where account_id = (select auth.uid())));

create policy "Accounts manage their own watch history" on public.watch_history
  for all to authenticated
  using (profile_id in (select id from public.profiles where account_id = (select auth.uid())))
  with check (profile_id in (select id from public.profiles where account_id = (select auth.uid())));

create policy "Accounts manage their own playback progress" on public.playback_progress
  for all to authenticated
  using (profile_id in (select id from public.profiles where account_id = (select auth.uid())))
  with check (profile_id in (select id from public.profiles where account_id = (select auth.uid())));

create policy "Accounts manage their own ratings" on public.ratings
  for all to authenticated
  using (profile_id in (select id from public.profiles where account_id = (select auth.uid())))
  with check (profile_id in (select id from public.profiles where account_id = (select auth.uid())));
