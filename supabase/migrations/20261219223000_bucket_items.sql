-- Bucket list experiences: "Skydive", "Cooking class in Italy". Places stay in wish_countries.
create table public.bucket_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  place text check (place is null or char_length(place) <= 80),
  country_code text check (country_code is null or country_code ~ '^[a-z]{2}$'),
  vibe text check (vibe is null or vibe in ('adventure','food','nature','culture','celebration','chill')),
  private boolean not null default false,
  done boolean not null default false,
  done_at date,
  done_trip_id uuid references public.trips(id) on delete set null,
  created_at timestamptz not null default now()
);
create index bucket_items_user on public.bucket_items (user_id, created_at);
alter table public.bucket_items enable row level security;
create policy "see own, and friends' or trip-mates' shared items" on public.bucket_items for select to authenticated
  using (user_id = (select auth.uid()) or (not private and (private.shares_trip(user_id) or private.is_friend(user_id))));
create policy "add own items" on public.bucket_items for insert to authenticated with check (user_id = (select auth.uid()));
create policy "edit own items" on public.bucket_items for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "remove own items" on public.bucket_items for delete to authenticated using (user_id = (select auth.uid()));
-- At most 200 items each.
create or replace function private.bucket_cap() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.bucket_items where user_id = new.user_id) >= 200 then
    raise exception 'bucket list is full';
  end if;
  return new;
end $$;
create trigger bucket_cap before insert on public.bucket_items for each row execute function private.bucket_cap();
