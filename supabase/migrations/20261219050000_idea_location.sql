-- Ideas can sit on the map before they're in the plan.
alter table public.ideas
  add column if not exists lat double precision,
  add column if not exists lon double precision,
  add column if not exists geo_tried boolean not null default false;
