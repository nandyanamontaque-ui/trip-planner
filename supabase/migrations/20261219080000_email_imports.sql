-- Booking email imports: every trip gets its own inbox address (<inbox_code>@trips.getsendera.com).
-- Cloudflare Email Routing hands each email to the "email-in" edge function, which reads it with AI
-- and adds the bookings as "pending" until someone on the trip confirms them.

create or replace function private.new_inbox_code(trip_name text) returns text
language plpgsql volatile set search_path = '' as $$
declare
  base text := left(trim(both '-' from regexp_replace(translate(lower(coalesce(trip_name, '')), 'áàäâãéèëêíìïîóòöôõúùüûñç', 'aaaaaeeeeiiiiooooouuuunc'), '[^a-z0-9]+', '-', 'g')), 14);
  code text;
begin
  if base = '' then base := 'trip'; end if;
  loop
    code := trim(both '-' from base) || '-' || substr(md5(gen_random_uuid()::text), 1, 4);
    exit when not exists (select 1 from public.trips where inbox_code = code);
  end loop;
  return code;
end $$;

alter table public.trips add column if not exists inbox_code text unique;

create or replace function private.set_inbox_code() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.inbox_code is null then new.inbox_code := private.new_inbox_code(new.name); end if;
  return new;
end $$;
drop trigger if exists trips_inbox_code on public.trips;
create trigger trips_inbox_code before insert on public.trips for each row execute function private.set_inbox_code();

update public.trips set inbox_code = private.new_inbox_code(name) where inbox_code is null;
alter table public.trips alter column inbox_code set not null;

-- Imported bookings wait for a person to check them.
alter table public.bookings add column if not exists status text not null default 'confirmed' check (status in ('confirmed', 'pending'));

-- A log of what arrived, so the app can say "we couldn't read X" and so we can cap how many emails a trip gets.
create table public.inbound_emails (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  sender uuid references auth.users(id) on delete set null,
  subject text,
  status text not null check (status in ('added', 'nothing', 'failed', 'limit')),
  added int not null default 0,
  created_at timestamptz not null default now()
);
create index inbound_emails_trip_idx on public.inbound_emails(trip_id, created_at desc);
alter table public.inbound_emails enable row level security;
create policy "members read inbox log" on public.inbound_emails for select to authenticated using (private.is_trip_member(trip_id));
alter publication supabase_realtime add table public.inbound_emails;

-- For the edge function only: which trip an address belongs to, and which member (if any) sent it.
create or replace function public.inbox_lookup(code text, senders text[])
returns table (trip_id uuid, user_id uuid)
language sql stable security definer set search_path = '' as $$
  select t.id, (
    select m.user_id from public.trip_members m join auth.users u on u.id = m.user_id
    where m.trip_id = t.id and lower(u.email) = any (select lower(s) from unnest(senders) s)
    limit 1)
  from public.trips t where t.inbox_code = lower(code);
$$;
revoke all on function public.inbox_lookup(text, text[]) from public, anon, authenticated;
grant execute on function public.inbox_lookup(text, text[]) to service_role;
