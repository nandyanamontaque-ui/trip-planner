-- Tags on ideas: preset keys (restaurant, cafe, hike...) or custom labels stored as 'c:<label>'.
alter table public.ideas add column if not exists tags text[] not null default '{}';
alter table public.ideas drop constraint if exists ideas_tags_check;
alter table public.ideas add constraint ideas_tags_check check (cardinality(tags) <= 8);
