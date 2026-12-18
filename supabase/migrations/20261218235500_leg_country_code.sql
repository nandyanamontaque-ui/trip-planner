alter table public.legs add column country_code text check (country_code ~ '^[a-z]{2}$');
