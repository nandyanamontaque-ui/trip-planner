-- How many people are going (can be more than have joined in the app). The app tunes itself: 1 solo, 2 duo, 3-5 crew, 6+ big group.
alter table public.trips add column party_size int not null default 1 check (party_size between 1 and 200);
