begin;

-- Keep the currently deployed four-argument API working until the matching
-- application release is deployed. The wrapper derives the count while
-- holding the same table lock, then delegates to the hardened function.
create function public.replace_transactions(
  p_scope text,
  p_from date,
  p_to date,
  p_transactions jsonb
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
  expected_existing_count integer;
begin
  if p_scope not in ('all', 'range') then
    raise exception 'Invalid import scope';
  end if;

  if p_scope = 'range' and (p_from is null or p_to is null or p_from > p_to) then
    raise exception 'Invalid import date range';
  end if;

  lock table public.transactions in share row exclusive mode;

  if p_scope = 'range' then
    select count(*)::integer
    into expected_existing_count
    from public.transactions
    where user_id is null
      and spent_date >= p_from
      and spent_date <= p_to;
  else
    select count(*)::integer
    into expected_existing_count
    from public.transactions
    where user_id is null;
  end if;

  return query
  select *
  from public.replace_transactions(
    p_scope,
    p_from,
    p_to,
    p_transactions,
    expected_existing_count
  );
end;
$$;

revoke execute on function public.replace_transactions(text, date, date, jsonb)
  from public, anon, authenticated;
grant execute on function public.replace_transactions(text, date, date, jsonb)
  to service_role;

commit;
