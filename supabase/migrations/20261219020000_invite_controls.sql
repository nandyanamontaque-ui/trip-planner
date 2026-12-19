-- Invite controls: the trip owner picks who can join with the link (anyone, ask first, or nobody),
-- approves or declines requests, resets the link, and can remove people.
alter table public.trips add column join_mode text not null default 'open' check (join_mode in ('open', 'approve', 'off'));

create table public.join_requests (
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);
alter table public.join_requests enable row level security;
create policy "see own or owned requests" on public.join_requests for select to authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from public.trips t where t.id = trip_id and t.created_by = (select auth.uid())));
create policy "cancel or decline requests" on public.join_requests for delete to authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from public.trips t where t.id = trip_id and t.created_by = (select auth.uid())));
alter publication supabase_realtime add table public.join_requests;

-- Joining now respects join_mode. Returns {"status": "joined" | "pending" | "closed" | "invalid", "trip": id}.
create or replace function public.request_join(p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare t uuid; m text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select id, join_mode into t, m from public.trips where invite_code = lower(trim(p_code));
  if t is null then return jsonb_build_object('status', 'invalid'); end if;
  if exists (select 1 from public.trip_members where trip_id = t and user_id = auth.uid()) then
    return jsonb_build_object('status', 'joined', 'trip', t);
  end if;
  if m = 'off' then return jsonb_build_object('status', 'closed'); end if;
  if m = 'approve' then
    insert into public.join_requests (trip_id, user_id) values (t, auth.uid()) on conflict do nothing;
    return jsonb_build_object('status', 'pending');
  end if;
  insert into public.trip_members (trip_id, user_id, role) values (t, auth.uid(), 'member') on conflict do nothing;
  return jsonb_build_object('status', 'joined', 'trip', t);
end; $$;
revoke execute on function public.request_join(text) from public, anon;
grant execute on function public.request_join(text) to authenticated;

-- The old join function now follows the same rules.
create or replace function public.join_trip(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  r := public.request_join(p_code);
  if r->>'status' <> 'joined' then raise exception '%', r->>'status'; end if;
  return (r->>'trip')::uuid;
end; $$;

-- The owner sees who is asking (requesters are not on the trip yet, so profiles are not visible otherwise).
create or replace function public.trip_join_requests(p_trip uuid)
returns table (user_id uuid, display_name text, created_at timestamptz)
language sql security definer set search_path = '' stable as $$
  select r.user_id, p.display_name, r.created_at
  from public.join_requests r join public.profiles p on p.id = r.user_id
  join public.trips t on t.id = r.trip_id
  where r.trip_id = p_trip and t.created_by = auth.uid()
  order by r.created_at;
$$;

create or replace function public.approve_join(p_trip uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.trips where id = p_trip and created_by = auth.uid()) then raise exception 'not owner'; end if;
  if not exists (select 1 from public.join_requests where trip_id = p_trip and user_id = p_user) then raise exception 'no request'; end if;
  insert into public.trip_members (trip_id, user_id, role) values (p_trip, p_user, 'member') on conflict do nothing;
  delete from public.join_requests where trip_id = p_trip and user_id = p_user;
end; $$;

revoke execute on function public.trip_join_requests(uuid), public.approve_join(uuid, uuid) from public, anon;
grant execute on function public.trip_join_requests(uuid), public.approve_join(uuid, uuid) to authenticated;

-- Members can edit the trip, but only the owner controls who gets in.
create or replace function private.guard_invite_settings()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.join_mode is distinct from old.join_mode or new.invite_code is distinct from old.invite_code)
     and old.created_by is distinct from auth.uid() then
    raise exception 'only the owner can change invite settings';
  end if;
  return new;
end; $$;
create trigger trips_guard_invite before update on public.trips
  for each row execute function private.guard_invite_settings();
