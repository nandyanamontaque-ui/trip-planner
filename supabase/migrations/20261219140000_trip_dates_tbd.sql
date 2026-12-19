-- Trips can be made before the dates are known: start_date holds a placeholder until dates_set.
alter table public.trips add column if not exists dates_set boolean not null default true;
alter table public.trips add column if not exists rough_month text check (rough_month is null or rough_month ~ '^\d{4}-\d{2}$');
