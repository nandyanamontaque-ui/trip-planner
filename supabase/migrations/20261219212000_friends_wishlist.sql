-- Friends (private, mutual): find someone by username, they accept, then you can see each other's travel
-- profile and add each other to trips in one tap. One row per pair, a < b.
create table public.friendships (
  a uuid not null references public.profiles(id) on delete cascade,
  b uuid not null references public.profiles(id) on delete cascade,
  requested_by uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (a, b),
  check (a < b)
);
create index friendships_b_idx on public.friendships(b);
alter table public.friendships enable row level security;
create policy "see own friendships" on public.friendships for select to authenticated
  using ((select auth.uid()) in (a, b));
alter publication supabase_realtime add table public.friendships;

create or replace function private.is_friend(other uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friendships f where f.status = 'accepted'
    and f.a = least(auth.uid(), other) and f.b = greatest(auth.uid(), other));
$$;
revoke all on function private.is_friend(uuid) from public, anon;
grant execute on function private.is_friend(uuid) to authenticated;

-- Friends can see each other's profile and countries, like trip-mates can.
create policy "friends read profiles" on public.profiles for select to authenticated using (private.is_friend(id));
create policy "friends see countries" on public.visited_countries for select to authenticated using (private.is_friend(user_id));

-- Bucket list: countries you want to go to.
create table public.wish_countries (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  country_code text not null check (country_code ~ '^[a-z]{2}$'),
  created_at timestamptz not null default now(),
  primary key (user_id, country_code)
);
alter table public.wish_countries enable row level security;
create policy "see own, trip-mates and friends wishes" on public.wish_countries for select to authenticated
  using (user_id = (select auth.uid()) or private.shares_trip(user_id) or private.is_friend(user_id));
create policy "add own wishes" on public.wish_countries for insert to authenticated with check (user_id = (select auth.uid()));
create policy "remove own wishes" on public.wish_countries for delete to authenticated using (user_id = (select auth.uid()));

-- Your own map color on your profile.
alter table public.profiles add column if not exists map_color text check (map_color ~ '^#[0-9a-f]{6}$');
grant update (map_color) on public.profiles to authenticated;

-- Search by exact username or its start. Only returns the public basics.
create or replace function public.find_people(q text)
returns table (id uuid, username text, display_name text, avatar_url text, status text, requested_by uuid)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.display_name, p.avatar_url, f.status, f.requested_by
  from public.profiles p
  left join public.friendships f on f.a = least(auth.uid(), p.id) and f.b = greatest(auth.uid(), p.id)
  where auth.uid() is not null and p.id <> auth.uid() and p.username is not null
    and char_length(trim(q)) >= 2
    and lower(p.username) like lower(replace(replace(trim(leading '@' from trim(q)), '%', ''), '_', '\_')) || '%'
  order by (lower(p.username) = lower(trim(leading '@' from trim(q)))) desc, p.username
  limit 10;
$$;
revoke all on function public.find_people(text) from public, anon;
grant execute on function public.find_people(text) to authenticated;

-- Everyone you're friends with or have a request with, plus people from your trips to suggest.
create or replace function public.my_people()
returns table (id uuid, username text, display_name text, avatar_url text, status text, requested_by uuid, trips int)
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as uid),
  rel as (
    select case when f.a = me.uid then f.b else f.a end as other, f.status, f.requested_by
    from public.friendships f, me where me.uid in (f.a, f.b)
  ),
  mates as (
    select b.user_id as other, count(distinct a.trip_id)::int as trips
    from public.trip_members a join public.trip_members b on a.trip_id = b.trip_id, me
    where a.user_id = me.uid and b.user_id <> me.uid group by b.user_id
  )
  select p.id, p.username, p.display_name, p.avatar_url, rel.status, rel.requested_by, coalesce(mates.trips, 0)
  from public.profiles p
  left join rel on rel.other = p.id
  left join mates on mates.other = p.id
  where rel.other is not null or mates.other is not null;
$$;
revoke all on function public.my_people() from public, anon;
grant execute on function public.my_people() to authenticated;

-- Ask, accept (asking someone who already asked you accepts), or remove.
create or replace function public.friend_request(other uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); cur public.friendships;
begin
  if me is null or other is null or other = me then raise exception 'bad request'; end if;
  if not exists (select 1 from public.profiles where id = other) then raise exception 'not found'; end if;
  select * into cur from public.friendships where a = least(me, other) and b = greatest(me, other);
  if cur is null then
    if (select count(*) from public.friendships where requested_by = me and status = 'pending' and created_at > now() - interval '1 day') >= 50 then
      raise exception 'too many requests';
    end if;
    insert into public.friendships (a, b, requested_by) values (least(me, other), greatest(me, other), me);
    return 'pending';
  elsif cur.status = 'pending' and cur.requested_by <> me then
    update public.friendships set status = 'accepted' where a = cur.a and b = cur.b;
    return 'accepted';
  end if;
  return cur.status;
end $$;
revoke all on function public.friend_request(uuid) from public, anon;
grant execute on function public.friend_request(uuid) to authenticated;

create or replace function public.friend_remove(other uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.friendships where a = least(auth.uid(), other) and b = greatest(auth.uid(), other);
$$;
revoke all on function public.friend_remove(uuid) from public, anon;
grant execute on function public.friend_remove(uuid) to authenticated;

-- Add a friend straight to a trip you're on (they can leave anytime). Respects "link off".
create or replace function public.add_friend_to_trip(p_trip uuid, friend uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare t public.trips;
begin
  if not private.is_trip_member(p_trip) then raise exception 'not a member'; end if;
  if not private.is_friend(friend) then raise exception 'not a friend'; end if;
  select * into t from public.trips where id = p_trip;
  if t.created_by <> auth.uid() and coalesce(t.join_mode, 'open') <> 'open' then raise exception 'only the planner can add people'; end if;
  insert into public.trip_members (trip_id, user_id, role) values (p_trip, friend, 'member') on conflict do nothing;
end $$;
revoke all on function public.add_friend_to_trip(uuid, uuid) from public, anon;
grant execute on function public.add_friend_to_trip(uuid, uuid) to authenticated;
