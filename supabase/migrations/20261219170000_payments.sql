-- Paid plans through Stripe Payment Links (web only). The stripe-webhook edge function
-- (service role) is the only writer; people can still only read their own row.

alter table public.entitlements
  add column if not exists plan_until timestamptz,          -- null = no end date (a live subscription renews itself)
  add column if not exists stripe_customer text,
  add column if not exists stripe_sub text;
create index if not exists entitlements_stripe_sub on public.entitlements (stripe_sub);

-- One-time Trip Pass: Premium for everyone on one trip.
create table if not exists public.trip_passes (
  trip_id uuid primary key references public.trips(id) on delete cascade,
  bought_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.trip_passes enable row level security;
create policy "members see pass" on public.trip_passes for select to authenticated
  using (private.is_trip_member(trip_id));

-- Every Stripe event we handled (also stops double-processing when Stripe retries).
-- Payments whose email has no Sendera account yet wait here until that person signs up.
create table if not exists public.stripe_events (
  id text primary key,
  type text not null,
  email text,
  user_id uuid,
  kind text,               -- premium | plus | founding | pass
  trip_id uuid,
  sub_id text,
  customer text,
  applied boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.stripe_events enable row level security;  -- no policies: service role only

-- For the webhook: find an account by email.
create or replace function private.user_by_email(p_email text) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from auth.users where lower(email) = lower(p_email) limit 1
$$;
revoke all on function private.user_by_email(text) from public, anon, authenticated;

create or replace function public.user_by_email(p_email text) returns uuid
language sql stable security definer set search_path = '' as $$ select private.user_by_email(p_email) $$;
revoke all on function public.user_by_email(text) from public, anon, authenticated;
grant execute on function public.user_by_email(text) to service_role;

-- The plan that actually applies to me right now, optionally inside one trip:
-- my own plan if it hasn't run out, else Premium if the trip has a Trip Pass
-- or its owner is on Premium Plus.
create or replace function public.my_plan(p_trip uuid default null) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  own text;
begin
  if me is null then return 'free'; end if;
  select plan into own from public.entitlements
    where user_id = me and (plan_until is null or plan_until > now());
  if own in ('plus', 'premium') then return own; end if;
  if p_trip is not null and private.is_trip_member(p_trip) then
    if exists (select 1 from public.trip_passes where trip_id = p_trip) then return 'premium'; end if;
    if exists (
      select 1 from public.trips t join public.entitlements e on e.user_id = t.created_by
      where t.id = p_trip and e.plan = 'plus' and (e.plan_until is null or e.plan_until > now())
    ) then return 'premium'; end if;
  end if;
  return 'free';
end $$;
revoke all on function public.my_plan(uuid) from public, anon;
grant execute on function public.my_plan(uuid) to authenticated;

-- Called by the app after sign-in: apply payments made with this account's email
-- before the account existed (or before the webhook could match it).
create or replace function public.claim_purchases() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  my_email text;
  ev record;
  n integer := 0;
begin
  if me is null then return 0; end if;
  select email into my_email from auth.users where id = me;
  for ev in select * from public.stripe_events
    where not applied and user_id is null and lower(email) = lower(my_email) order by created_at
  loop
    perform private.apply_purchase(me, ev.kind, ev.trip_id, ev.sub_id, ev.customer);
    update public.stripe_events set applied = true, user_id = me where id = ev.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.claim_purchases() from public, anon;
grant execute on function public.claim_purchases() to authenticated;

-- Shared by the webhook and claim_purchases.
create or replace function private.apply_purchase(p_user uuid, p_kind text, p_trip uuid, p_sub text, p_customer text)
returns void language plpgsql security definer set search_path = '' as $$
declare cur record;
begin
  insert into public.entitlements (user_id) values (p_user) on conflict (user_id) do nothing;
  select * into cur from public.entitlements where user_id = p_user;
  if p_kind in ('premium', 'plus') then
    update public.entitlements set
      plan = p_kind,
      plan_until = null, stripe_sub = p_sub, stripe_customer = coalesce(p_customer, stripe_customer),
      note = 'stripe subscription', updated_at = now()
    where user_id = p_user;
  elsif p_kind = 'founding' then
    update public.entitlements set
      founder = true,
      plan = case when cur.plan = 'plus' then 'plus' else 'premium' end,
      -- A year from now, or a year added on top of time already paid for.
      plan_until = case when cur.plan_until is not null and cur.plan_until > now() then cur.plan_until + interval '1 year'
                        when cur.plan <> 'free' and cur.plan_until is null and cur.stripe_sub is null then null
                        else now() + interval '1 year' end,
      stripe_customer = coalesce(p_customer, stripe_customer),
      note = 'founding member', updated_at = now()
    where user_id = p_user;
  elsif p_kind = 'pass' and p_trip is not null then
    insert into public.trip_passes (trip_id, bought_by) values (p_trip, p_user) on conflict (trip_id) do nothing;
  end if;
end $$;
revoke all on function private.apply_purchase(uuid, text, uuid, text, text) from public, anon, authenticated;

create or replace function public.apply_purchase(p_user uuid, p_kind text, p_trip uuid, p_sub text, p_customer text)
returns void language sql security definer set search_path = '' as $$ select private.apply_purchase(p_user, p_kind, p_trip, p_sub, p_customer) $$;
revoke all on function public.apply_purchase(uuid, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.apply_purchase(uuid, text, uuid, text, text) to service_role;

-- Subscription ended or stopped paying: back to free (founder time already paid for is kept).
create or replace function public.end_subscription(p_sub text) returns void
language sql security definer set search_path = '' as $$
  update public.entitlements set
    plan = case when founder and plan_until is not null and plan_until > now() then 'premium' else 'free' end,
    stripe_sub = null, note = 'subscription ended', updated_at = now()
  where stripe_sub = p_sub;
$$;
revoke all on function public.end_subscription(text) from public, anon, authenticated;
grant execute on function public.end_subscription(text) to service_role;
