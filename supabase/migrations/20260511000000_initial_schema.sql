create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid null,
  spent_date date not null,
  category text not null check (category in ('식비', '생활', '유흥', '깨비', '주거', '기타')),
  amount_vnd numeric(18, 0) not null check (amount_vnd > 0),
  amount_krw numeric(18, 0) not null check (amount_krw > 0),
  input_currency text not null check (input_currency in ('VND', 'KRW')),
  input_amount numeric(18, 0) not null check (input_amount > 0),
  vnd_to_krw numeric(18, 8) not null check (vnd_to_krw > 0),
  exchange_rate_status text not null check (exchange_rate_status in ('정상', '이상')),
  memo text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index transactions_spent_date_idx
  on public.transactions (spent_date);

create index transactions_category_spent_date_idx
  on public.transactions (category, spent_date);

create index transactions_user_spent_date_idx
  on public.transactions (user_id, spent_date);

create trigger set_transactions_updated_at
before update on public.transactions
for each row
execute function public.set_updated_at();

create table public.electric_meter_readings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid null,
  reading_date date not null,
  meter_value numeric(18, 2) not null check (meter_value >= 0),
  rate_vnd_per_unit numeric(18, 0) not null default 4400 check (rate_vnd_per_unit > 0),
  vnd_to_krw numeric(18, 8) not null check (vnd_to_krw > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index electric_meter_readings_date_idx
  on public.electric_meter_readings (reading_date);

create index electric_meter_readings_user_date_idx
  on public.electric_meter_readings (user_id, reading_date);

create unique index electric_meter_readings_user_date_unique_idx
  on public.electric_meter_readings (
    coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid),
    reading_date
  );

create trigger set_electric_meter_readings_updated_at
before update on public.electric_meter_readings
for each row
execute function public.set_updated_at();

create table public.exchange_rate_logs (
  id uuid primary key default gen_random_uuid(),
  vnd_to_krw numeric(18, 8) not null check (vnd_to_krw > 0),
  status text not null check (status in ('정상', '이상')),
  source text null,
  published_at timestamptz null,
  fetched_at timestamptz not null default now(),
  error_message text null,
  created_at timestamptz not null default now()
);

create index exchange_rate_logs_fetched_at_idx
  on public.exchange_rate_logs (fetched_at desc);

create index exchange_rate_logs_status_fetched_at_idx
  on public.exchange_rate_logs (status, fetched_at desc);

-- MVP RLS policy proposal
-- ------------------------------------------------------------
-- MVP currently routes database access through server-side Next.js APIs.
-- Therefore RLS is intentionally NOT enabled by this migration.
--
-- When Supabase Auth is introduced, review and apply policies like the
-- commented examples below. Do not enable these policies for the public
-- unauthenticated MVP unless the app's access-control strategy has been
-- confirmed.
--
-- alter table public.transactions enable row level security;
--
-- create policy "Users can read their transactions"
--   on public.transactions
--   for select
--   using (user_id = auth.uid());
--
-- create policy "Users can insert their transactions"
--   on public.transactions
--   for insert
--   with check (user_id = auth.uid());
--
-- create policy "Users can update their transactions"
--   on public.transactions
--   for update
--   using (user_id = auth.uid())
--   with check (user_id = auth.uid());
--
-- create policy "Users can delete their transactions"
--   on public.transactions
--   for delete
--   using (user_id = auth.uid());
--
-- alter table public.electric_meter_readings enable row level security;
--
-- create policy "Users can read their electric readings"
--   on public.electric_meter_readings
--   for select
--   using (user_id = auth.uid());
--
-- create policy "Users can insert their electric readings"
--   on public.electric_meter_readings
--   for insert
--   with check (user_id = auth.uid());
--
-- create policy "Users can update their electric readings"
--   on public.electric_meter_readings
--   for update
--   using (user_id = auth.uid())
--   with check (user_id = auth.uid());
--
-- create policy "Users can delete their electric readings"
--   on public.electric_meter_readings
--   for delete
--   using (user_id = auth.uid());
--
-- exchange_rate_logs is app-level operational data. Prefer server-only access
-- through service-role APIs. If client reads are ever needed, expose only a
-- narrowed API response instead of broad table-level access.
