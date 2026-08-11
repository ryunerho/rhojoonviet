begin;

alter table public.exchange_rate_logs
  add column if not exists usd_to_krw numeric(18, 8) null,
  add column if not exists usd_status text not null default '이상';

alter table public.exchange_rate_logs
  drop constraint if exists exchange_rate_logs_usd_to_krw_check,
  add constraint exchange_rate_logs_usd_to_krw_check
    check (usd_to_krw is null or usd_to_krw > 0),
  drop constraint if exists exchange_rate_logs_usd_status_check,
  add constraint exchange_rate_logs_usd_status_check
    check (usd_status in ('정상', '이상'));

commit;
