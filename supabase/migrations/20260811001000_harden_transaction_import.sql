begin;

drop function if exists public.replace_transactions(text, date, date, jsonb);

create function public.replace_transactions(
  p_scope text,
  p_from date,
  p_to date,
  p_transactions jsonb,
  p_expected_existing_count integer
)
returns table (
  deleted_count integer,
  inserted_count integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  current_existing_count integer;
begin
  if p_scope not in ('all', 'range') then
    raise exception 'Invalid import scope';
  end if;

  if p_expected_existing_count is null or p_expected_existing_count < 0 then
    raise exception 'Invalid expected existing count';
  end if;

  if p_transactions is null or jsonb_typeof(p_transactions) <> 'array' then
    raise exception 'Transactions payload must be a JSON array';
  end if;

  if p_scope = 'range' then
    if p_from is null or p_to is null or p_from > p_to then
      raise exception 'Invalid import date range';
    end if;

    if exists (
      select 1
      from jsonb_to_recordset(p_transactions) as incoming (spent_date date)
      where incoming.spent_date < p_from or incoming.spent_date > p_to
    ) then
      raise exception 'Transactions outside target range are not allowed';
    end if;
  end if;

  lock table public.transactions in share row exclusive mode;

  if p_scope = 'range' then
    select count(*)::integer
    into current_existing_count
    from public.transactions
    where user_id is null
      and spent_date >= p_from
      and spent_date <= p_to;
  else
    select count(*)::integer
    into current_existing_count
    from public.transactions
    where user_id is null;
  end if;

  if current_existing_count <> p_expected_existing_count then
    raise exception 'Import target changed after preview';
  end if;

  if p_scope = 'range' then
    delete from public.transactions
    where user_id is null
      and spent_date >= p_from
      and spent_date <= p_to;
  else
    delete from public.transactions
    where user_id is null;
  end if;

  get diagnostics deleted_count = row_count;

  insert into public.transactions (
    user_id,
    spent_date,
    category,
    amount_vnd,
    amount_krw,
    input_currency,
    input_amount,
    vnd_to_krw,
    exchange_rate_status,
    memo
  )
  select
    null,
    incoming.spent_date,
    incoming.category,
    incoming.amount_vnd,
    incoming.amount_krw,
    incoming.input_currency,
    incoming.input_amount,
    incoming.vnd_to_krw,
    incoming.exchange_rate_status,
    incoming.memo
  from jsonb_to_recordset(p_transactions) as incoming (
    spent_date date,
    category text,
    amount_vnd numeric,
    amount_krw numeric,
    input_currency text,
    input_amount numeric,
    vnd_to_krw numeric,
    exchange_rate_status text,
    memo text
  );

  get diagnostics inserted_count = row_count;
  return next;
end;
$$;

revoke execute on function public.replace_transactions(text, date, date, jsonb, integer)
  from public, anon, authenticated;
grant execute on function public.replace_transactions(text, date, date, jsonb, integer)
  to service_role;

commit;
