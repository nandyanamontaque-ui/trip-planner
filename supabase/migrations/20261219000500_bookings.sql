-- Bookings: flights, stays, transport, activities. Typed in by hand now; email imports fill the same table later.
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  leg_id uuid references public.legs(id) on delete set null,
  kind text not null check (kind in ('flight', 'stay', 'transport', 'activity', 'other')),
  title text not null check (char_length(title) between 1 and 200),
  start_date date,
  start_time text check (start_time ~ '^\d{2}:\d{2}$'),
  end_date date,
  end_time text check (end_time ~ '^\d{2}:\d{2}$'),
  from_place text check (char_length(from_place) <= 200),
  to_place text check (char_length(to_place) <= 200),
  address text check (char_length(address) <= 400),
  confirmation text check (char_length(confirmation) <= 100),
  link text check (char_length(link) <= 1000),
  notes text check (char_length(notes) <= 2000),
  travelers uuid[] not null default '{}',
  source text not null default 'manual' check (source in ('manual', 'email')),
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create index bookings_trip_idx on public.bookings(trip_id);

alter table public.bookings enable row level security;
create policy "members all bookings" on public.bookings for all to authenticated
  using (private.is_trip_member(trip_id)) with check (private.is_trip_member(trip_id));

alter publication supabase_realtime add table public.bookings;
