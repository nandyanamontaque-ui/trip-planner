-- Every brainstorm result is kept so it doesn't vanish when you leave the screen. Starred ones stay pinned at the top.
create table public.brainstorm_ideas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  batch uuid not null,
  idea jsonb not null,
  starred boolean not null default false,
  created_at timestamptz not null default now()
);
create index brainstorm_ideas_user_time on public.brainstorm_ideas (user_id, created_at desc);
alter table public.brainstorm_ideas enable row level security;
create policy "own brainstorm ideas" on public.brainstorm_ideas for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
