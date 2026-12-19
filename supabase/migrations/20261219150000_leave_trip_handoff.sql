-- Leave a trip. If you're the owner, the next person (or the one you pick) becomes the owner and keeps the trip.
create or replace function public.leave_trip(p_trip uuid, p_heir uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); heir uuid;
begin
  if not exists (select 1 from public.trip_members where trip_id = p_trip and user_id = me) then raise exception 'not a member'; end if;
  if exists (select 1 from public.trips where id = p_trip and created_by = me) then
    select m.user_id into heir from public.trip_members m
      where m.trip_id = p_trip and m.user_id <> me and (p_heir is null or m.user_id = p_heir)
      order by m.created_at, m.user_id limit 1;
    if heir is null then raise exception 'nobody else is on this trip'; end if;
    update public.trip_members set role = 'owner' where trip_id = p_trip and user_id = heir;
    update public.trips set created_by = heir where id = p_trip;
  end if;
  delete from public.trip_members where trip_id = p_trip and user_id = me;
end; $$;
revoke all on function public.leave_trip(uuid, uuid) from public, anon;
grant execute on function public.leave_trip(uuid, uuid) to authenticated;
