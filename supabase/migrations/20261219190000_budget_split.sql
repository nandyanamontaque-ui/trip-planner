-- Budget breakdown: planned amounts per category (flights, stays, food...), in the trip currency.
alter table public.expenses drop constraint if exists expenses_category_check;
alter table public.expenses add constraint expenses_category_check
  check (category in ('flight', 'food', 'stay', 'transport', 'activity', 'shopping', 'other'));
alter table public.trips add column if not exists budget_split jsonb
  check (budget_split is null or jsonb_typeof(budget_split) = 'object');
