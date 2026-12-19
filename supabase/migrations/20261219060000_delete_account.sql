-- "Delete my account" (Apple requires it in-app).
-- Trips you share with others are handed to the longest-standing other member so the group keeps them.
-- Trips only you are in are deleted. Then the login itself is deleted, which cascades your rows.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  t record;
  heir uuid;
begin
  if me is null then
    raise exception 'not signed in';
  end if;
  for t in select id from public.trips where created_by = me loop
    select m.user_id into heir from public.trip_members m
      where m.trip_id = t.id and m.user_id <> me
      order by m.created_at, m.user_id limit 1;
    if heir is null then
      delete from public.trips where id = t.id;
    else
      update public.trips set created_by = heir where id = t.id;
      update public.trip_members set role = 'owner' where trip_id = t.id and user_id = heir;
    end if;
  end loop;
  delete from auth.users where id = me;
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
