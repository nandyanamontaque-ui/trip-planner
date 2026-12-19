-- Paybacks the receiver hasn't confirmed yet don't change balances.
-- Recorded by the person who got paid: counts right away. Recorded by anyone else: waits for the receiver.
alter table public.settlements add column status text not null default 'confirmed' check (status in ('pending', 'confirmed'));
alter table public.profiles add column pay_cash boolean not null default false;

create or replace function private.settlement_status()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.status := case when new.to_user = auth.uid() then 'confirmed' else 'pending' end;
  elsif new.status is distinct from old.status and old.to_user is distinct from auth.uid() then
    raise exception 'only the person who got paid can confirm';
  end if;
  return new;
end; $$;
create trigger settlements_status before insert or update on public.settlements
  for each row execute function private.settlement_status();
