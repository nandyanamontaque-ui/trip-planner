-- day_index -1 = a note for the whole trip (shopping lists, reminders), not tied to a day or stop.
alter table public.day_notes drop constraint if exists day_notes_day_index_check;
alter table public.day_notes add constraint day_notes_day_index_check check (day_index >= -1 and day_index <= 365);
