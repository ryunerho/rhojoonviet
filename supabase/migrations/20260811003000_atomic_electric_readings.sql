begin;

create or replace function public.upsert_electric_reading(
  p_reading_date date,
  p_meter_value numeric,
  p_rate_vnd_per_unit numeric,
  p_vnd_to_krw numeric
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
    or p_vnd_to_krw is null or p_vnd_to_krw <= 0 then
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
  order by reading_date desc
  limit 1;

  select meter_value into next_meter
  from public.electric_meter_readings
  where user_id is null
    and date_trunc('month', reading_date) = date_trunc('month', p_reading_date)
    and reading_date > p_reading_date
  order by reading_date asc
  limit 1;

  if previous_meter is not null and p_meter_value < previous_meter then
    raise exception 'Electric reading is lower than previous';
  end if;

  if next_meter is not null and p_meter_value > next_meter then
    raise exception 'Electric reading is higher than next';
  end if;

  if target_id is null then
    return query
    insert into public.electric_meter_readings (
      user_id,
      reading_date,
      meter_value,
      rate_vnd_per_unit,
      vnd_to_krw
    ) values (
      null,
      p_reading_date,
      p_meter_value,
      p_rate_vnd_per_unit,
      p_vnd_to_krw
    )
    returning *;
  else
    return query
    update public.electric_meter_readings
    set meter_value = p_meter_value,
        rate_vnd_per_unit = p_rate_vnd_per_unit,
        vnd_to_krw = p_vnd_to_krw
    where id = target_id
    returning *;
  end if;
end;
$$;

create or replace function public.update_electric_reading(
  p_id uuid,
  p_meter_value numeric
)
returns setof public.electric_meter_readings
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.electric_meter_readings%rowtype;
  previous_meter numeric;
  next_meter numeric;
begin
  if p_id is null or p_meter_value is null or p_meter_value < 0 then
    raise exception 'Invalid electric reading';
  end if;

  lock table public.electric_meter_readings in share row exclusive mode;

  select * into target
  from public.electric_meter_readings
  where id = p_id and user_id is null;

  if not found then
    raise exception 'Electric reading not found';
  end if;

  select meter_value into previous_meter
  from public.electric_meter_readings
  where user_id is null
    and date_trunc('month', reading_date) = date_trunc('month', target.reading_date)
    and reading_date < target.reading_date
  order by reading_date desc
  limit 1;

  select meter_value into next_meter
  from public.electric_meter_readings
  where user_id is null
    and date_trunc('month', reading_date) = date_trunc('month', target.reading_date)
    and reading_date > target.reading_date
  order by reading_date asc
  limit 1;

  if previous_meter is not null and p_meter_value < previous_meter then
    raise exception 'Electric reading is lower than previous';
  end if;

  if next_meter is not null and p_meter_value > next_meter then
    raise exception 'Electric reading is higher than next';
  end if;

  return query
  update public.electric_meter_readings
  set meter_value = p_meter_value
  where id = p_id and user_id is null
  returning *;
end;
$$;

revoke execute on function public.upsert_electric_reading(date, numeric, numeric, numeric)
  from public, anon, authenticated;
grant execute on function public.upsert_electric_reading(date, numeric, numeric, numeric)
  to service_role;

revoke execute on function public.update_electric_reading(uuid, numeric)
  from public, anon, authenticated;
grant execute on function public.update_electric_reading(uuid, numeric)
  to service_role;

commit;
