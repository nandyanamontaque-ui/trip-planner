-- Private budget comfort: each person privately says how much they're comfortable spending on a trip.
-- Nobody can read anyone else's number. The trip only sees how many people answered and the shared
-- comfort zone (the lowest number, rounded down), through budget_overlap().
create table public.budget_comfort (
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  amount numeric not null check (amount > 0 and amount < 10000000),
  updated_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);
alter table public.budget_comfort enable row level security;
create policy "own budget read" on public.budget_comfort for select to authenticated using (user_id = (select auth.uid()));
create policy "own budget add" on public.budget_comfort for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_trip_member(trip_id));
create policy "own budget change" on public.budget_comfort for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and private.is_trip_member(trip_id));
create policy "own budget remove" on public.budget_comfort for delete to authenticated using (user_id = (select auth.uid()));

create or replace function public.budget_overlap(p_trip uuid)
returns table (answered int, comfort numeric)
language sql stable security definer set search_path = '' as $$
  select count(*)::int,
         case when count(*) >= 2 then floor(min(b.amount) / 50) * 50 end
  from public.budget_comfort b
  where b.trip_id = p_trip and private.is_trip_member(p_trip);
$$;
revoke all on function public.budget_overlap(uuid) from public, anon;
grant execute on function public.budget_overlap(uuid) to authenticated;

-- Travel documents: only the owner can see them. We store the kind and expiry date, never document numbers.
create table public.travel_docs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  kind text not null check (kind in ('passport', 'visa', 'license', 'insurance', 'other')),
  label text check (char_length(label) <= 80),
  country_code text check (char_length(country_code) = 2),
  expires_on date,
  created_at timestamptz not null default now()
);
alter table public.travel_docs enable row level security;
create policy "own docs" on public.travel_docs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create index travel_docs_user on public.travel_docs (user_id);

-- A third plan for later.
alter table public.entitlements drop constraint if exists entitlements_plan_check;
alter table public.entitlements add constraint entitlements_plan_check check (plan in ('free', 'premium', 'plus'));
