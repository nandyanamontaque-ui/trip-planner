-- Stage 3: money. Expenses with who paid and how it's split, in any currency, plus settle-ups.
-- The app never moves money: settle up opens Venmo / Cash App / PayPal or shows Zelle details, then records it.

alter table public.trips add column currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$');

-- How each person likes to get paid back (visible to people they share a trip with).
alter table public.profiles
  add column pay_venmo text check (char_length(pay_venmo) <= 60),
  add column pay_cashapp text check (char_length(pay_cashapp) <= 60),
  add column pay_paypal text check (char_length(pay_paypal) <= 60),
  add column pay_zelle text check (char_length(pay_zelle) <= 120);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  leg_id uuid references public.legs(id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  category text not null default 'other' check (category in ('food', 'stay', 'transport', 'activity', 'shopping', 'other')),
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  -- trip currency per 1 unit of this currency, saved when the expense is added so totals don't drift
  rate numeric(18, 8) not null default 1 check (rate > 0),
  paid_by uuid not null references public.profiles(id) on delete cascade,
  spent_on date,
  split text not null default 'equal' check (split in ('equal', 'amounts')),
  notes text check (char_length(notes) <= 1000),
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index expenses_trip_idx on public.expenses(trip_id);

-- Each person's part of an expense, in the expense's currency. Parts add up to the amount.
create table public.expense_shares (
  expense_id uuid not null references public.expenses(id) on delete cascade,
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount numeric(14, 2) not null check (amount >= 0),
  primary key (expense_id, user_id)
);
create index expense_shares_trip_idx on public.expense_shares(trip_id);

create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  from_user uuid not null references public.profiles(id) on delete cascade,
  to_user uuid not null references public.profiles(id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  method text check (method in ('venmo', 'cashapp', 'paypal', 'zelle', 'cash', 'other')),
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (from_user <> to_user)
);
create index settlements_trip_idx on public.settlements(trip_id);

alter table public.expenses enable row level security;
alter table public.expense_shares enable row level security;
alter table public.settlements enable row level security;
create policy "members all expenses" on public.expenses for all to authenticated
  using (private.is_trip_member(trip_id)) with check (private.is_trip_member(trip_id));
create policy "members all shares" on public.expense_shares for all to authenticated
  using (private.is_trip_member(trip_id)) with check (private.is_trip_member(trip_id));
create policy "members all settlements" on public.settlements for all to authenticated
  using (private.is_trip_member(trip_id)) with check (private.is_trip_member(trip_id));

alter publication supabase_realtime add table public.expenses, public.expense_shares, public.settlements;
