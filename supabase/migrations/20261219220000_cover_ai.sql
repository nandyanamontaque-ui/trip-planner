-- AI trip cover images (Premium). Counted on their own, separate from the AI chat pool.
create table public.cover_ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  trip_id uuid references public.trips(id) on delete set null,
  created_at timestamptz not null default now()
);
create index cover_ai_usage_user_time on public.cover_ai_usage (user_id, created_at desc);
alter table public.cover_ai_usage enable row level security;
create policy "own cover usage read" on public.cover_ai_usage for select to authenticated using (user_id = (select auth.uid()));
-- Rows are written only by the cover-ai edge function (service role).
revoke insert, update, delete on public.cover_ai_usage from anon, authenticated;
