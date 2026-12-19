-- Shared notes on the route: one per stop, one per travel leg between stops.
alter table public.legs add column if not exists note text check (note is null or char_length(note) <= 2000);
alter table public.segments add column if not exists note text check (note is null or char_length(note) <= 2000);
