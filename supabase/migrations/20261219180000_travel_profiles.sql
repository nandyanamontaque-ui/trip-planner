-- Travel profiles: a photo, a short bio, home country, and every country you've been to.
-- Visible to you and to people you share a trip with (friends come later).
alter table public.profiles
  add column if not exists avatar_url text check (avatar_url is null or avatar_url ~ '^https://'),
  add column if not exists bio text check (char_length(bio) <= 200),
  add column if not exists home_country text check (home_country is null or home_country ~ '^[a-z]{2}$'),
  add column if not exists onboarded boolean not null default false;

create table if not exists public.visited_countries (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  country_code text not null check (country_code ~ '^[a-z]{2}$'),
  created_at timestamptz not null default now(),
  primary key (user_id, country_code)
);
alter table public.visited_countries enable row level security;
create policy "see own and trip-mates countries" on public.visited_countries for select to authenticated
  using (user_id = (select auth.uid()) or private.shares_trip(user_id));
create policy "add own countries" on public.visited_countries for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "remove own countries" on public.visited_countries for delete to authenticated
  using (user_id = (select auth.uid()));

-- Profile photos: public bucket, each person writes only inside their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy "avatar upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatar update own" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatar delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
