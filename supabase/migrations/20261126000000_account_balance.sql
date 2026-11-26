begin;

-- 계좌 잔고 (Task 106).
-- 현재 잔고 = 기준 잔고 + 기준 시각 뒤 입금 합 - 기준 시각 뒤 입력된 거래 amount_vnd 합.
-- 차감 제외: '기타' 카테고리, Excel 업로드(기간 교체)로 들어온 거래(excluded_from_balance).
-- 잔고 자체는 저장하지 않고 매번 계산한다 → 거래 수정·삭제가 자동 반영된다.
create table public.account_balance (
  id boolean primary key default true check (id),
  base_amount_vnd numeric(22, 0) not null check (base_amount_vnd >= 0),
  base_set_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger set_account_balance_updated_at
before update on public.account_balance
for each row execute function public.set_updated_at();

create table public.account_deposits (
  id uuid primary key default gen_random_uuid(),
  amount_vnd numeric(22, 0) not null check (amount_vnd > 0),
  created_at timestamptz not null default now()
);

create index account_deposits_created_at_idx on public.account_deposits (created_at);

alter table public.account_balance enable row level security;
alter table public.account_deposits enable row level security;
revoke all privileges on table public.account_balance from public, anon, authenticated;
revoke all privileges on table public.account_deposits from public, anon, authenticated;
grant all privileges on table public.account_balance to service_role;
grant all privileges on table public.account_deposits to service_role;

alter table public.transactions
  add column if not exists excluded_from_balance boolean not null default false;

create index if not exists transactions_created_at_idx on public.transactions (created_at);

create or replace function public.get_account_balance()
returns table (base_amount_vnd numeric, base_set_at timestamptz, balance_vnd numeric)
language sql
stable
security definer
set search_path = public
as $$
  select
    b.base_amount_vnd,
    b.base_set_at,
    b.base_amount_vnd
      + coalesce((select sum(d.amount_vnd) from public.account_deposits d where d.created_at > b.base_set_at), 0)
      - coalesce((
        select sum(t.amount_vnd) from public.transactions t
        where t.created_at > b.base_set_at
          and t.category <> '기타'
          and not t.excluded_from_balance
      ), 0)
  from public.account_balance b
  where b.id;
$$;

revoke execute on function public.get_account_balance() from public, anon, authenticated;
grant execute on function public.get_account_balance() to service_role;

-- 금액수정: 기준 시각은 DB now()로 정한다(서버 시계와 거래 created_at 시계를 맞춘다).
create or replace function public.set_account_balance(p_amount_vnd numeric)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.account_balance (id, base_amount_vnd, base_set_at)
  values (true, p_amount_vnd, now())
  on conflict (id) do update
    set base_amount_vnd = excluded.base_amount_vnd, base_set_at = excluded.base_set_at;
$$;

revoke execute on function public.set_account_balance(numeric) from public, anon, authenticated;
grant execute on function public.set_account_balance(numeric) to service_role;

-- Excel 업로드로 넣는 거래는 잔고 차감에서 뺀다(20261014000000 정의에 excluded_from_balance만 추가).
create or replace function public.replace_transactions(
  p_scope text,
  p_from date,
  p_to date,
  p_currency text,
  p_transactions jsonb,
  p_expected_existing_count integer
)
returns table (deleted_count integer, inserted_count integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  current_existing_count integer;
begin
  if p_scope not in ('all', 'range')
    or p_currency !~ '^[A-Z]{3}$' or p_currency = 'KPW'
    or p_expected_existing_count is null or p_expected_existing_count < 0
    or p_transactions is null or jsonb_typeof(p_transactions) <> 'array' then
    raise exception 'Invalid import request';
  end if;
  if p_scope = 'range' and (p_from is null or p_to is null or p_from > p_to) then
    raise exception 'Invalid import date range';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_transactions) as incoming (spent_date date, input_currency text)
    where incoming.input_currency <> p_currency
      or (p_scope = 'range' and (incoming.spent_date < p_from or incoming.spent_date > p_to))
  ) then
    raise exception 'Transactions outside target currency or date range are not allowed';
  end if;

  lock table public.transactions in share row exclusive mode;
  select count(*)::integer into current_existing_count
  from public.transactions
  where user_id is null and input_currency = p_currency
    and (p_scope = 'all' or (spent_date >= p_from and spent_date <= p_to));
  if current_existing_count <> p_expected_existing_count then
    raise exception 'Import target changed after preview';
  end if;

  delete from public.transactions
  where user_id is null and input_currency = p_currency
    and (p_scope = 'all' or (spent_date >= p_from and spent_date <= p_to));
  get diagnostics deleted_count = row_count;

  insert into public.transactions (
    user_id, spent_date, category, amount_vnd, amount_krw, input_currency,
    input_amount, input_to_krw, vnd_to_krw, exchange_rate_status, memo, excluded_from_balance
  )
  select null, incoming.spent_date, incoming.category, incoming.amount_vnd, incoming.amount_krw,
    incoming.input_currency, incoming.input_amount, incoming.input_to_krw, incoming.vnd_to_krw,
    incoming.exchange_rate_status, incoming.memo, true
  from jsonb_to_recordset(p_transactions) as incoming (
    spent_date date, category text, amount_vnd numeric, amount_krw numeric,
    input_currency text, input_amount numeric, input_to_krw numeric,
    vnd_to_krw numeric, exchange_rate_status text, memo text
  );
  get diagnostics inserted_count = row_count;
  return next;
end;
$$;

revoke execute on function public.replace_transactions(text, date, date, text, jsonb, integer)
  from public, anon, authenticated;
grant execute on function public.replace_transactions(text, date, date, text, jsonb, integer)
  to service_role;

commit;
