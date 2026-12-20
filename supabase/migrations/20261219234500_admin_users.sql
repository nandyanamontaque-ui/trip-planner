-- Private admin signup list for Dyana.
-- The app may call this as any signed-in user, but the function returns account
-- data only when the caller's own auth email is the admin email below.
create or replace function public.admin_users()
returns table (
  id uuid,
  display_name text,
  username text,
  email text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  provider text,
  plan text,
  trips_created bigint,
  trips_joined bigint
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from auth.users me
    where me.id = auth.uid()
      and lower(me.email) = 'nandyanamontaque@gmail.com'
  ) then
    raise exception 'not_admin' using errcode = '42501';
  end if;

  return query
  select
    u.id,
    p.display_name,
    p.username,
    u.email::text,
    u.created_at,
    u.last_sign_in_at,
    u.raw_app_meta_data ->> 'provider',
    case
      when e.plan in ('premium', 'plus') and (e.plan_until is null or e.plan_until > now()) then e.plan
      else 'free'
    end,
    (select count(*) from public.trips tr where tr.created_by = u.id),
    (select count(*) from public.trip_members tm where tm.user_id = u.id)
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join public.entitlements e on e.user_id = u.id
  order by u.created_at desc;
end $$;

revoke all on function public.admin_users() from public, anon;
grant execute on function public.admin_users() to authenticated;
