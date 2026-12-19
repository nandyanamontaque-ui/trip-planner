-- Apple Cash (Apple Pay between people): stored as the phone number or email tied to the person's Apple ID.
alter table public.profiles add column pay_applecash text check (char_length(pay_applecash) <= 120);

alter table public.settlements drop constraint if exists settlements_method_check;
alter table public.settlements add constraint settlements_method_check
  check (method in ('venmo', 'cashapp', 'paypal', 'zelle', 'applecash', 'cash', 'other'));
