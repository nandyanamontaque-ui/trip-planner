-- Travelers who haven't joined yet ("guests"), trip budget goal, expense status, booking price/payment.

create table if not exists public.trip_guests (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  claimed_by uuid references public.profiles(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists trip_guests_trip on public.trip_guests(trip_id);
alter table public.trip_guests enable row level security;
create policy "members all guests" on public.trip_guests for all using (private.is_trip_member(trip_id)) with check (private.is_trip_member(trip_id));
alter publication supabase_realtime add table public.trip_guests;

-- A "person" on a trip is a member or an unclaimed guest. Money rows may point at either.
create or replace function private.is_trip_person(t uuid, p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.trip_members where trip_id = t and user_id = p)
      or exists (select 1 from public.trip_guests where trip_id = t and id = p and claimed_by is null);
$$;

alter table public.expense_shares drop constraint if exists expense_shares_user_id_fkey;
alter table public.expenses drop constraint if exists expenses_paid_by_fkey;
alter table public.settlements drop constraint if exists settlements_from_user_fkey;
alter table public.settlements drop constraint if exists settlements_to_user_fkey;

create or replace function private.check_money_people() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'expenses' then
    if not private.is_trip_person(new.trip_id, new.paid_by) then raise exception 'payer is not on this trip'; end if;
  elsif tg_table_name = 'expense_shares' then
    if not private.is_trip_person(new.trip_id, new.user_id) then raise exception 'person is not on this trip'; end if;
  else
    if not private.is_trip_person(new.trip_id, new.from_user) or not private.is_trip_person(new.trip_id, new.to_user) then
      raise exception 'person is not on this trip';
    end if;
  end if;
  return new;
end; $$;
create trigger expenses_people before insert or update of paid_by on public.expenses for each row execute function private.check_money_people();
create trigger shares_people before insert or update of user_id on public.expense_shares for each row execute function private.check_money_people();
create trigger settlements_people before insert or update of from_user, to_user on public.settlements for each row execute function private.check_money_people();

-- Keep the old cascade behaviour when an account is deleted.
create or replace function private.cleanup_person() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.expense_shares where user_id = old.id;
  delete from public.expenses where paid_by = old.id;
  delete from public.settlements where from_user = old.id or to_user = old.id;
  return old;
end; $$;
create trigger profiles_cleanup_money after delete on public.profiles for each row execute function private.cleanup_person();

-- Paying a guest back can't wait for the guest to confirm.
create or replace function private.settlement_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.status := case
      when new.to_user = auth.uid() then 'confirmed'
      when exists (select 1 from public.trip_guests g where g.id = new.to_user) then 'confirmed'
      else 'pending' end;
  elsif new.status is distinct from old.status and old.to_user is distinct from auth.uid() then
    raise exception 'only the person who got paid can confirm';
  end if;
  return new;
end; $$;

-- "I'm Simon": move a guest's money and bookings to the member who joined.
create or replace function public.claim_guest(g uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); t uuid;
begin
  select trip_id into t from public.trip_guests where id = g and claimed_by is null;
  if t is null then raise exception 'guest not found'; end if;
  if not exists (select 1 from public.trip_members where trip_id = t and user_id = me) then raise exception 'not a member'; end if;
  -- merge shares where I already have one on the same expense
  update public.expense_shares s set amount = s.amount + x.amount
    from public.expense_shares x where x.user_id = g and s.user_id = me and s.expense_id = x.expense_id;
  delete from public.expense_shares x where x.user_id = g and exists (select 1 from public.expense_shares s where s.user_id = me and s.expense_id = x.expense_id);
  update public.trip_guests set claimed_by = me where id = g;
  update public.expense_shares set user_id = me where user_id = g;
  update public.expenses set paid_by = me where paid_by = g;
  update public.settlements set from_user = me where from_user = g;
  update public.settlements set to_user = me where to_user = g;
  delete from public.settlements where from_user = to_user;
  update public.bookings set travelers = array_replace(travelers, g, me) where trip_id = t and g = any(travelers);
end; $$;
revoke all on function public.claim_guest(uuid) from public, anon;
grant execute on function public.claim_guest(uuid) to authenticated;

alter table public.trips add column if not exists budget numeric check (budget is null or budget > 0);

alter table public.expenses add column if not exists status text not null default 'paid' check (status in ('planned', 'booked', 'paid'));
alter table public.expenses drop constraint if exists expenses_split_check;
alter table public.expenses add constraint expenses_split_check check (split in ('equal', 'amounts', 'none'));

alter table public.bookings add column if not exists price numeric check (price is null or price >= 0);
alter table public.bookings add column if not exists price_currency text check (price_currency is null or price_currency ~ '^[A-Z]{3}$');
alter table public.bookings add column if not exists paid text check (paid is null or paid in ('paid', 'unpaid'));
alter table public.bookings add column if not exists pay_by date;
alter table public.bookings drop constraint if exists bookings_status_check;
alter table public.bookings add constraint bookings_status_check check (status in ('confirmed', 'pending', 'planned'));
