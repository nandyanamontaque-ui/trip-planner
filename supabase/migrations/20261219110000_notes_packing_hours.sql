-- Notes on each day of a trip, shared with everyone on it.
create table public.day_notes (
  trip_id uuid not null references public.trips(id) on delete cascade,
  day_index int not null check (day_index between 0 and 365),
  body text not null default '' check (char_length(body) <= 2000),
  updated_by uuid default auth.uid() references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (trip_id, day_index)
);
alter table public.day_notes enable row level security;
create policy "members all day notes" on public.day_notes for all to authenticated
  using (private.is_trip_member(trip_id)) with check (private.is_trip_member(trip_id));

-- Packing list: shared items (owner_id null) everyone sees, and personal items only their owner sees.
create table public.packing_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  owner_id uuid references public.profiles(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 120),
  done boolean not null default false,
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index packing_items_trip_idx on public.packing_items(trip_id);
alter table public.packing_items enable row level security;
create policy "members see shared and own packing" on public.packing_items for all to authenticated
  using (private.is_trip_member(trip_id) and (owner_id is null or owner_id = (select auth.uid())))
  with check (private.is_trip_member(trip_id) and (owner_id is null or owner_id = (select auth.uid())));

-- Opening hours from Google, saved with a place or idea: [{open:{day,hour,minute}, close:{...}}], day 0 = Sunday.
alter table public.places add column hours jsonb;
alter table public.ideas add column hours jsonb;

alter publication supabase_realtime add table public.day_notes, public.packing_items;
