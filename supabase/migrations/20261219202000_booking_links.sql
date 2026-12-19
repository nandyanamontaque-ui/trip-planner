-- A Money expense can come from a booking (its price), and a return booking can point at its outbound (one roundtrip price).
alter table public.expenses add column if not exists booking_id uuid references public.bookings(id) on delete set null;
create unique index if not exists expenses_booking_id_key on public.expenses(booking_id) where booking_id is not null;
alter table public.bookings add column if not exists return_of uuid references public.bookings(id) on delete set null;
alter table public.bookings drop constraint if exists bookings_return_not_self;
alter table public.bookings add constraint bookings_return_not_self check (return_of is null or return_of <> id);
