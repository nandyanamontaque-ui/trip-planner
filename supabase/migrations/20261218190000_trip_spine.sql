-- Stage 1: the trip spine. Applied to Supabase project "trip-planner" on 2026-12-18.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  lang text not null default 'en' check (lang in ('en','es')),
  created_at timestamptz not null default now()
);
create table public.trips (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  start_date date not null default current_date,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table public.trip_members (
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  created_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);
create table public.legs (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  position int not null default 0,
  name text not null check (char_length(name) between 1 and 160),
  country text, lat double precision, lon double precision,
  nights int not null default 2 check (nights between 0 and 365),
  created_at timestamptz not null default now()
);
create index legs_trip_idx on public.legs(trip_id, position);
create table public.places (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  leg_id uuid not null references public.legs(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  note text, lat double precision, lon double precision,
  day_index int check (day_index >= 0),          -- day within its stop (0 = first day there)
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index places_leg_idx on public.places(leg_id, position);
create index places_trip_idx on public.places(trip_id);
create table public.segments (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  from_leg uuid not null references public.legs(id) on delete cascade,
  to_leg uuid not null references public.legs(id) on delete cascade,
  mode text not null default 'bus' check (mode in ('flight','bus','car','train','ferry')),
  hours numeric(6,2) check (hours >= 0),         -- null = use the app's estimate
  unique (from_leg, to_leg)
);
create index segments_trip_idx on public.segments(trip_id);

create schema if not exists private;
grant usage on schema private to authenticated;
create or replace function private.is_trip_member(t uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.trip_members m where m.trip_id = t and m.user_id = auth.uid());
$$;
revoke all on function private.is_trip_member(uuid) from public, anon;
grant execute on function private.is_trip_member(uuid) to authenticated;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)));
  return new;
end; $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.handle_new_trip()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.trip_members (trip_id, user_id, role) values (new.id, new.created_by, 'owner');
  return new;
end; $$;
revoke execute on function public.handle_new_trip() from public, anon, authenticated;
create trigger on_trip_created after insert on public.trips for each row execute function public.handle_new_trip();

create or replace function public.reorder_legs(p_trip uuid, p_ids uuid[])
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not private.is_trip_member(p_trip) then raise exception 'not a member'; end if;
  update public.legs l set position = x.ord - 1
  from unnest(p_ids) with ordinality as x(id, ord)
  where l.id = x.id and l.trip_id = p_trip;
end; $$;
revoke execute on function public.reorder_legs(uuid, uuid[]) from anon;
grant execute on function public.reorder_legs(uuid, uuid[]) to authenticated;

alter table public.profiles enable row level security;
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.legs enable row level security;
alter table public.places enable row level security;
alter table public.segments enable row level security;

create policy "own profile read" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "own profile update" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "members read trips" on public.trips for select to authenticated using (private.is_trip_member(id) or created_by = (select auth.uid()));
create policy "create own trips" on public.trips for insert to authenticated with check (created_by = (select auth.uid()));
create policy "members update trips" on public.trips for update to authenticated using (private.is_trip_member(id)) with check (private.is_trip_member(id));
create policy "owner deletes trips" on public.trips for delete to authenticated using (created_by = (select auth.uid()));
create policy "members read membership" on public.trip_members for select to authenticated using (private.is_trip_member(trip_id));
create policy "members all legs" on public.legs for all to authenticated using (private.is_trip_member(trip_id)) with check (private.is_trip_member(trip_id));
create policy "members all places" on public.places for all to authenticated using (private.is_trip_member(trip_id)) with check (private.is_trip_member(trip_id));
create policy "members all segments" on public.segments for all to authenticated using (private.is_trip_member(trip_id)) with check (private.is_trip_member(trip_id));
