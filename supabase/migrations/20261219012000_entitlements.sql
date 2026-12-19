-- Who has premium. People can read their own plan but never change it from the app:
-- only the database owner (or a future payment webhook) can write here.
create table public.entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'premium')),
  note text,
  updated_at timestamptz not null default now()
);
alter table public.entitlements enable row level security;
create policy "own plan read" on public.entitlements for select to authenticated using (user_id = (select auth.uid()));
