-- People can name their own budget/expense categories. Custom ones are stored as 'c:<name>' (up to 30 chars).
alter table public.expenses drop constraint if exists expenses_category_check;
alter table public.expenses add constraint expenses_category_check check (
  category = any (array['flight','food','stay','transport','activity','shopping','other'])
  or (category ~ '^c:.+' and char_length(category) <= 32)
);
