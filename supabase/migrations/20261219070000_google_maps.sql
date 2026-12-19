-- Google place search + travel times, through the "maps" edge function (the key stays on the server).
create table if not exists public.map_cache (
  key text primary key,
  data jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.map_cache enable row level security; -- no policies: only the server (service role) touches it

create table if not exists public.map_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  kind text not null check (kind in ('search', 'route')),
  created_at timestamptz not null default now()
);
create index if not exists map_usage_user_idx on public.map_usage(user_id, created_at);
alter table public.map_usage enable row level security;
create policy "own map usage" on public.map_usage for select to authenticated using (user_id = (select auth.uid()));

-- What we know about a real place, for places in the plan and ideas.
alter table public.places
  add column if not exists address text,
  add column if not exists rating real,
  add column if not exists rating_count integer,
  add column if not exists kind text,
  add column if not exists maps_url text,
  add column if not exists gplace text;
alter table public.ideas
  add column if not exists address text,
  add column if not exists rating real,
  add column if not exists rating_count integer,
  add column if not exists kind text,
  add column if not exists maps_url text,
  add column if not exists gplace text;

-- Real road/transit time for a hop, kept apart from what people type in themselves.
alter table public.segments
  add column if not exists real_hours real,
  add column if not exists real_km real,
  add column if not exists real_mode text;
