-- Bucket list items can have several tags (preset keys or 'c:<custom label>'); vibe is kept only for old rows.
alter table public.bucket_items add column tags text[] not null default '{}';
alter table public.bucket_items add constraint bucket_items_tags_check check (cardinality(tags) <= 8 and char_length(array_to_string(tags, '|')) <= 240);
update public.bucket_items set tags = array[vibe] where vibe is not null;
update public.bucket_items set country_code = 'tr' where country_code is null and (place ilike '%turk%' or title ilike '%turkey%');
