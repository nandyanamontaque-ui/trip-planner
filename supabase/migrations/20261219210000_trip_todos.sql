-- Trip to-dos: "Apply for Vietnam visa by Jan 10". Shared ones (owner_id null) everyone on the trip sees,
-- can be handed to one person (assignee_id); private ones only their owner sees. Reminders read due_date later.
create table public.trip_todos (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  owner_id uuid references public.profiles(id) on delete cascade,
  assignee_id uuid references public.profiles(id) on delete set null,
  title text not null check (char_length(title) between 1 and 160),
  due_date date,
  done boolean not null default false,
  done_by uuid references public.profiles(id) on delete set null,
  done_at timestamptz,
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index trip_todos_trip_idx on public.trip_todos(trip_id);
create index trip_todos_due_idx on public.trip_todos(due_date) where not done;
alter table public.trip_todos enable row level security;
create policy "members see shared and own todos" on public.trip_todos for all to authenticated
  using (private.is_trip_member(trip_id) and (owner_id is null or owner_id = (select auth.uid())))
  with check (private.is_trip_member(trip_id) and (owner_id is null or owner_id = (select auth.uid())));
alter publication supabase_realtime add table public.trip_todos;
