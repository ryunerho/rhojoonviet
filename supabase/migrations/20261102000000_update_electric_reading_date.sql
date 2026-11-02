begin;

-- 일자 수정 지원. 같은 달 안에서만 옮길 수 있다.
-- 기존 2인자 함수(uuid, numeric)는 배포 순서 문제를 피하려고 남긴다.
create or replace function public.update_electric_reading(
  p_id uuid,
  p_meter_value numeric,
  p_reading_date date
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
  if p_id is null or p_meter_value is null or p_meter_value < 0 or p_reading_date is null then
    raise exception 'Invalid electric reading';
  end if;

  lock table public.electric_meter_readings in share row exclusive mode;

  select * into target
  from public.electric_meter_readings
  where id = p_id and user_id is null;

  if not found then
    raise exception 'Electric reading not found';
  end if;

  if date_trunc('month', p_reading_date) <> date_trunc('month', target.reading_date) then
    raise exception 'Electric reading date must stay in the same month';
  end if;

  if exists (
    select 1
    from public.electric_meter_readings
    where user_id is null
      and reading_date = p_reading_date
      and id <> p_id
  ) then
    raise exception 'Electric reading date already exists';
  end if;

  select meter_value into previous_meter
  from public.electric_meter_readings
  where user_id is null
    and id <> p_id
    and date_trunc('month', reading_date) = date_trunc('month', p_reading_date)
    and reading_date < p_reading_date
  order by reading_date desc
  limit 1;

  select meter_value into next_meter
  from public.electric_meter_readings
  where user_id is null
    and id <> p_id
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

  return query
  update public.electric_meter_readings
  set meter_value = p_meter_value,
      reading_date = p_reading_date
  where id = p_id and user_id is null
  returning *;
end;
$$;

revoke execute on function public.update_electric_reading(uuid, numeric, date)
  from public, anon, authenticated;
grant execute on function public.update_electric_reading(uuid, numeric, date)
  to service_role;

commit;
