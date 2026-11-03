begin;

-- 알림 메모 바꾸기 규칙 (Task 54).
-- 카드 승인 알림의 가맹점 문구에 keyword가 들어 있으면 memo로 바꿔 대기 목록에 넣는다.
-- 접수 시점에만 적용한다. 이미 들어온 알림·저장된 거래는 바꾸지 않는다.
create table public.bank_memo_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid null,
  -- 앞뒤 공백 없이, 연속 공백은 하나로 정리해서 저장한다(API가 정리).
  keyword text not null check (char_length(keyword) between 1 and 100 and keyword = btrim(keyword)),
  memo text not null check (char_length(memo) between 1 and 200 and memo = btrim(memo)),
  created_at timestamptz not null default now()
);

-- 같은 포함 문구(대소문자 무시)는 하나만 둔다.
create unique index bank_memo_rules_keyword_key
  on public.bank_memo_rules (
    coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid),
    lower(keyword)
  );

alter table public.bank_memo_rules enable row level security;
revoke all privileges on table public.bank_memo_rules
  from public, anon, authenticated;
grant all privileges on table public.bank_memo_rules to service_role;

commit;
