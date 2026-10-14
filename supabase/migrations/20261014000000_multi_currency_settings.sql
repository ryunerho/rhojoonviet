begin;

alter table public.transactions
  alter column input_amount type numeric(22, 4) using input_amount::numeric(22, 4),
  add column if not exists input_to_krw numeric(18, 8) null;

alter table public.transactions
  drop constraint if exists transactions_input_to_krw_check,
  add constraint transactions_input_to_krw_check
    check (input_to_krw is null or input_to_krw > 0);

alter table public.transactions
  drop constraint if exists transactions_input_currency_check,
  add constraint transactions_input_currency_check
    check (input_currency ~ '^[A-Z]{3}$' and input_currency <> 'KPW');

alter table public.exchange_rate_logs
  add column if not exists rates_to_krw jsonb null;

alter table public.exchange_rate_logs
  drop constraint if exists exchange_rate_logs_rates_to_krw_check,
  add constraint exchange_rate_logs_rates_to_krw_check
    check (rates_to_krw is null or jsonb_typeof(rates_to_krw) = 'object');

alter table public.electric_meter_readings
  add column if not exists rate_currency text not null default 'VND',
  add column if not exists rate_amount_per_unit numeric(22, 4) null,
  add column if not exists rate_to_krw numeric(18, 8) null;

alter table public.electric_meter_readings
  drop constraint if exists electric_meter_readings_rate_currency_check,
  add constraint electric_meter_readings_rate_currency_check
    check (rate_currency ~ '^[A-Z]{3}$' and rate_currency <> 'KPW'),
  drop constraint if exists electric_meter_readings_rate_amount_per_unit_check,
  add constraint electric_meter_readings_rate_amount_per_unit_check
    check (rate_amount_per_unit is null or rate_amount_per_unit > 0),
  drop constraint if exists electric_meter_readings_rate_to_krw_check,
  add constraint electric_meter_readings_rate_to_krw_check
    check (rate_to_krw is null or rate_to_krw > 0);

create table if not exists public.app_settings (
  id boolean primary key default true check (id),
  selected_currency text not null default 'VND'
    check (selected_currency ~ '^[A-Z]{3}$' and selected_currency <> 'KPW'),
  electricity_rate_amount numeric(22, 4) not null default 4400 check (electricity_rate_amount > 0),
  electricity_rate_currency text not null default 'VND'
    check (electricity_rate_currency ~ '^[A-Z]{3}$' and electricity_rate_currency <> 'KPW'),
  electricity_rate_to_krw numeric(18, 8) null
    check (electricity_rate_to_krw is null or electricity_rate_to_krw > 0),
  updated_at timestamptz not null default now()
);

insert into public.app_settings (id, selected_currency, electricity_rate_amount, electricity_rate_currency)
values (true, 'VND', 4400, 'VND')
on conflict (id) do nothing;

create trigger set_app_settings_updated_at
before update on public.app_settings
for each row execute function public.set_updated_at();

alter table public.app_settings enable row level security;
revoke all privileges on table public.app_settings from public, anon, authenticated;
grant all privileges on table public.app_settings to service_role;

create or replace function public.upsert_electric_reading_multi_currency(
  p_reading_date date,
  p_meter_value numeric,
  p_rate_vnd_per_unit numeric,
  p_vnd_to_krw numeric,
  p_rate_amount_per_unit numeric,
  p_rate_currency text,
  p_rate_to_krw numeric
)
returns setof public.electric_meter_readings
language plpgsql
security definer
set search_path = public
as $$
declare
  target_id uuid;
  previous_meter numeric;
  next_meter numeric;
begin
  if p_reading_date is null
    or p_meter_value is null or p_meter_value < 0
    or p_rate_vnd_per_unit is null or p_rate_vnd_per_unit <= 0
    or p_vnd_to_krw is null or p_vnd_to_krw <= 0
    or p_rate_amount_per_unit is null or p_rate_amount_per_unit <= 0
    or p_rate_to_krw is null or p_rate_to_krw <= 0
    or p_rate_currency !~ '^[A-Z]{3}$' or p_rate_currency = 'KPW' then
    raise exception 'Invalid electric reading';
  end if;

  lock table public.electric_meter_readings in share row exclusive mode;

  select id into target_id
  from public.electric_meter_readings
  where user_id is null and reading_date = p_reading_date;

  select meter_value into previous_meter
  from public.electric_meter_readings
  where user_id is null
    and date_trunc('month', reading_date) = date_trunc('month', p_reading_date)
    and reading_date < p_reading_date
  order by reading_date desc limit 1;

  select meter_value into next_meter
  from public.electric_meter_readings
  where user_id is null
    and date_trunc('month', reading_date) = date_trunc('month', p_reading_date)
    and reading_date > p_reading_date
  order by reading_date asc limit 1;

  if previous_meter is not null and p_meter_value < previous_meter then
    raise exception 'Electric reading is lower than previous';
  end if;
  if next_meter is not null and p_meter_value > next_meter then
    raise exception 'Electric reading is higher than next';
  end if;

  if target_id is null then
    return query
    insert into public.electric_meter_readings (
      user_id, reading_date, meter_value, rate_vnd_per_unit, vnd_to_krw,
      rate_currency, rate_amount_per_unit, rate_to_krw
    ) values (
      null, p_reading_date, p_meter_value, p_rate_vnd_per_unit, p_vnd_to_krw,
      p_rate_currency, p_rate_amount_per_unit, p_rate_to_krw
    ) returning *;
  else
    return query
    update public.electric_meter_readings
    set meter_value = p_meter_value,
        rate_vnd_per_unit = p_rate_vnd_per_unit,
        vnd_to_krw = p_vnd_to_krw,
        rate_currency = p_rate_currency,
        rate_amount_per_unit = p_rate_amount_per_unit,
        rate_to_krw = p_rate_to_krw
    where id = target_id returning *;
  end if;
end;
$$;

revoke execute on function public.upsert_electric_reading_multi_currency(date, numeric, numeric, numeric, numeric, text, numeric)
  from public, anon, authenticated;
grant execute on function public.upsert_electric_reading_multi_currency(date, numeric, numeric, numeric, numeric, text, numeric)
  to service_role;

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
    input_amount, input_to_krw, vnd_to_krw, exchange_rate_status, memo
  )
  select null, incoming.spent_date, incoming.category, incoming.amount_vnd, incoming.amount_krw,
    incoming.input_currency, incoming.input_amount, incoming.input_to_krw, incoming.vnd_to_krw,
    incoming.exchange_rate_status, incoming.memo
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
