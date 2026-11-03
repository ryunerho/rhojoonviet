begin;

-- SOL VN 결제 알림 "분류 대기" 목록 (Task 47).
-- 단축어 접수 API가 등록 대상·해석 불가 알림만 넣는다(승인취소·입금은 저장하지 않음).
-- 거래는 사용자가 앱에서 카테고리를 골라 저장할 때만 만들어진다.
create table public.bank_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid null,
  -- 공백을 정리한 알림 본문. 같은 알림이 두 번 접수되면 고유값으로 막는다.
  raw_text text not null check (char_length(raw_text) between 1 and 1000),
  kind text not null check (kind in ('card_approval', 'account_withdrawal', 'unparsed')),
  amount_vnd numeric(18, 0) null,
  -- 알림 수신 시각의 Asia/Ho_Chi_Minh 날짜(해석 불가 알림도 수신 날짜는 있다).
  spent_date date not null,
  memo text not null default '' check (char_length(memo) <= 200),
  received_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'registered', 'dismissed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- 해석된 알림만 금액이 있다. 해석 불가 알림은 금액을 추측하지 않는다.
  constraint bank_notifications_amount_matches_kind check (
    (kind = 'unparsed' and amount_vnd is null)
    or (kind <> 'unparsed' and amount_vnd is not null and amount_vnd > 0)
  )
);

create unique index bank_notifications_raw_text_key
  on public.bank_notifications (
    coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid),
    raw_text
  );

create index bank_notifications_pending_idx
  on public.bank_notifications (received_at)
  where status = 'pending';

create trigger set_bank_notifications_updated_at
before update on public.bank_notifications
for each row
execute function public.set_updated_at();

alter table public.bank_notifications enable row level security;
revoke all privileges on table public.bank_notifications
  from public, anon, authenticated;
grant all privileges on table public.bank_notifications to service_role;

-- 거래가 어느 알림에서 왔는지. 한 알림은 거래 하나에만 연결된다.
-- 알림을 지우면 거래는 남기고 연결만 끊는다.
alter table public.transactions
  add column if not exists bank_notification_id uuid null
    references public.bank_notifications (id) on delete set null;

create unique index if not exists transactions_bank_notification_id_key
  on public.transactions (bank_notification_id)
  where bank_notification_id is not null;

-- 거래 저장과 "등록" 처리를 같은 문장 안에서 한다. 대기 상태가 아니면
-- 예외로 거래 저장까지 되돌린다(중복 등록·무시한 알림 등록 방지).
-- 나중에 거래를 지워도 알림은 "등록"으로 남아 다시 대기 목록에 뜨지 않는다.
create or replace function public.mark_bank_notification_registered()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.bank_notification_id is null then
    return new;
  end if;

  update public.bank_notifications
  set status = 'registered'
  where id = new.bank_notification_id
    and status = 'pending';

  if not found then
    raise exception 'Bank notification is not pending'
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

revoke execute on function public.mark_bank_notification_registered()
  from public, anon, authenticated;
grant execute on function public.mark_bank_notification_registered()
  to service_role;

create trigger mark_bank_notification_registered
after insert on public.transactions
for each row
when (new.bank_notification_id is not null)
execute function public.mark_bank_notification_registered();

commit;
