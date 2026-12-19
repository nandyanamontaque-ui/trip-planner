-- Usernames: unique (case-insensitive), 3-20 letters, numbers, dots or underscores. Used to find friends later.
alter table public.profiles add column if not exists username text
  check (username is null or username ~ '^[a-z0-9._]{3,20}$');
create unique index if not exists profiles_username_key on public.profiles (lower(username));

-- Is a username free? Callable by signed-in people; reveals only yes/no.
create or replace function public.username_free(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles where lower(username) = lower(p_name) and id <> (select auth.uid()));
$$;
revoke execute on function public.username_free(text) from public, anon;
grant execute on function public.username_free(text) to authenticated;
