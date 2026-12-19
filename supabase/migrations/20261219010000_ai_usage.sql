-- Counts AI requests per person so one account can't run up the Claude bill.
create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null default 'brainstorm',
  created_at timestamptz not null default now()
);
create index ai_usage_user_time on public.ai_usage (user_id, created_at desc);
alter table public.ai_usage enable row level security;
-- People can log and see only their own uses. No update or delete, so the count can't be reset.
create policy "own usage read" on public.ai_usage for select to authenticated using (user_id = (select auth.uid()));
create policy "own usage insert" on public.ai_usage for insert to authenticated with check (user_id = (select auth.uid()));
