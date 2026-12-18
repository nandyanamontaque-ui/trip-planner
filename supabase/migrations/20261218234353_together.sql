-- Stage 2: invites, members, ideas, votes, must-dos, live updates

-- invite codes
alter table public.trips add column invite_code text not null unique
  default lower(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));

-- let PostgREST embed profiles from members / ideas / votes
alter table public.trip_members add constraint trip_members_profile_fk foreign key (user_id) references public.profiles(id) on delete cascade;

create table public.ideas (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  leg_id uuid references public.legs(id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  note text check (char_length(note) <= 1000),
  link text check (char_length(link) <= 1000),
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  place_id uuid references public.places(id) on delete set null,  -- set when the idea is in the plan
  created_at timestamptz not null default now()
);
create index ideas_trip_idx on public.ideas(trip_id);

create table public.idea_votes (
  idea_id uuid not null references public.ideas(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  trip_id uuid not null references public.trips(id) on delete cascade,
  must boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (idea_id, user_id)
);
create index idea_votes_trip_idx on public.idea_votes(trip_id);

-- helpers
create or replace function private.shares_trip(other uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.trip_members a join public.trip_members b on a.trip_id = b.trip_id
    where a.user_id = auth.uid() and b.user_id = other);
$$;
revoke all on function private.shares_trip(uuid) from public, anon;
grant execute on function private.shares_trip(uuid) to authenticated;

-- each person can star at most 3 must-dos per trip; votes must match the idea's trip
create or replace function private.check_vote()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.trip_id is distinct from (select trip_id from public.ideas where id = new.idea_id) then
    raise exception 'vote trip mismatch';
  end if;
  if new.must and (select count(*) from public.idea_votes v
      where v.trip_id = new.trip_id and v.user_id = new.user_id and v.must and v.idea_id <> new.idea_id) >= 3 then
    raise exception 'must_limit';
  end if;
  return new;
end; $$;
create trigger idea_votes_check before insert or update on public.idea_votes
  for each row execute function private.check_vote();

-- join by invite code (security definer on purpose: a non-member must be able to look up the code)
create or replace function public.join_trip(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select id into t from public.trips where invite_code = lower(trim(p_code));
  if t is null then raise exception 'invalid code'; end if;
  insert into public.trip_members (trip_id, user_id, role) values (t, auth.uid(), 'member')
    on conflict do nothing;
  return t;
end; $$;
revoke execute on function public.join_trip(text) from public, anon;
grant execute on function public.join_trip(text) to authenticated;

-- RLS
alter table public.ideas enable row level security;
alter table public.idea_votes enable row level security;

create policy "co-members read profiles" on public.profiles for select to authenticated using (private.shares_trip(id));
create policy "leave trip" on public.trip_members for delete to authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from public.trips t where t.id = trip_id and t.created_by = (select auth.uid())));

create policy "members all ideas" on public.ideas for all to authenticated
  using (private.is_trip_member(trip_id)) with check (private.is_trip_member(trip_id));

create policy "members read votes" on public.idea_votes for select to authenticated using (private.is_trip_member(trip_id));
create policy "own votes insert" on public.idea_votes for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_trip_member(trip_id));
create policy "own votes update" on public.idea_votes for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and private.is_trip_member(trip_id));
create policy "own votes delete" on public.idea_votes for delete to authenticated using (user_id = (select auth.uid()));

-- live updates
alter publication supabase_realtime add table public.trips, public.trip_members, public.legs, public.places, public.segments, public.ideas, public.idea_votes;
