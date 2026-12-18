alter table public.trips add column end_date date;
alter table public.trips add constraint trips_end_after_start check (end_date is null or end_date >= start_date);
