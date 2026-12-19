-- A trip's cover photo: picked from free photos or uploaded by someone on the trip.
alter table public.trips add column if not exists cover_url text check (cover_url is null or (char_length(cover_url) <= 1000 and cover_url ~ '^https://'));
alter table public.trips add column if not exists cover_credit text check (cover_credit is null or char_length(cover_credit) <= 300);
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('covers', 'covers', true, 5242880, array['image/jpeg','image/png','image/webp','image/heic'])
on conflict (id) do nothing;
create policy "members upload covers" on storage.objects for insert to authenticated
  with check (bucket_id = 'covers' and private.is_trip_member(((storage.foldername(name))[1])::uuid));
create policy "members replace covers" on storage.objects for update to authenticated
  using (bucket_id = 'covers' and private.is_trip_member(((storage.foldername(name))[1])::uuid));
create policy "members delete covers" on storage.objects for delete to authenticated
  using (bucket_id = 'covers' and private.is_trip_member(((storage.foldername(name))[1])::uuid));
