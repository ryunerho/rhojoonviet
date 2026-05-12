alter table public.transactions
  drop constraint if exists transactions_category_check;

alter table public.transactions
  add constraint transactions_category_check
  check (category in ('식비', '생활', '유흥', '깨비', '주거', '기타')) not valid;
