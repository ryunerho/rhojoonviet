begin;

-- All application data is accessed through server-side APIs with service_role.
-- Public Supabase Data API roles must not be able to bypass the app session.
alter table public.transactions enable row level security;
alter table public.electric_meter_readings enable row level security;
alter table public.exchange_rate_logs enable row level security;

revoke all privileges on table public.transactions
  from public, anon, authenticated;
revoke all privileges on table public.electric_meter_readings
  from public, anon, authenticated;
revoke all privileges on table public.exchange_rate_logs
  from public, anon, authenticated;

grant all privileges on table public.transactions to service_role;
grant all privileges on table public.electric_meter_readings to service_role;
grant all privileges on table public.exchange_rate_logs to service_role;

-- Keep operational functions server-only as well.
revoke execute on function public.set_updated_at()
  from public, anon, authenticated;
grant execute on function public.set_updated_at() to service_role;

revoke execute on function public.replace_transactions(text, date, date, jsonb)
  from public, anon, authenticated;
grant execute on function public.replace_transactions(text, date, date, jsonb)
  to service_role;

-- New public-schema objects should default to server-only access. A future
-- Supabase Auth rollout must add narrowly scoped grants and RLS policies in a
-- separate reviewed migration.
alter default privileges for role postgres in schema public
  revoke all privileges on tables from public, anon, authenticated;
alter default privileges for role postgres in schema public
  grant all privileges on tables to service_role;

alter default privileges for role postgres in schema public
  revoke all privileges on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema public
  grant all privileges on sequences to service_role;

alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;
alter default privileges for role postgres in schema public
  grant execute on functions to service_role;

commit;
