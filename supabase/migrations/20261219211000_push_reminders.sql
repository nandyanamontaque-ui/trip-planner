-- Web push reminders: browsers that said yes to notifications, a once-a-day job, and a log so nobody gets the same reminder twice.
create table public.push_subs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  lang text not null default 'en' check (lang in ('en', 'es')),
  created_at timestamptz not null default now()
);
create index push_subs_user_idx on public.push_subs(user_id);
alter table public.push_subs enable row level security;
create policy "own push subs" on public.push_subs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Server-only values (VAPID keys, the cron secret). RLS on with no policies: only the service role can read it.
create table public.app_secrets (name text primary key, value text not null);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;

create table public.reminder_log (
  user_id uuid not null references public.profiles(id) on delete cascade,
  ref_id uuid not null,
  stage text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, ref_id, stage)
);
alter table public.reminder_log enable row level security;
revoke all on public.reminder_log from anon, authenticated;

alter table public.profiles add column if not exists notify boolean not null default true;
grant update (notify) on public.profiles to authenticated;

create extension if not exists pg_cron;
create extension if not exists pg_net;
insert into public.app_secrets (name, value) values ('cron_secret', encode(extensions.gen_random_bytes(24), 'hex')) on conflict do nothing;

-- Every day at 14:00 UTC (9 AM New York): send due to-do and document reminders.
select cron.schedule('sendera-reminders', '0 14 * * *', $$
  select net.http_post(
    url := 'https://qkfspkvhlsjcxlxpvjho.supabase.co/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select value from public.app_secrets where name = 'cron_secret')),
    body := '{"action":"daily"}'::jsonb,
    timeout_milliseconds := 30000
  );
$$);
