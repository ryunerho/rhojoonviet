begin;

-- 알림 메모 바꾸기 규칙에 카테고리 지정 (Task 56).
-- 규칙에 카테고리가 있으면 접수할 때 알림에 함께 저장하고, 달력 탭 입력 시트가 그 카테고리로 열린다.
-- null이면 지금처럼 입력 시트 기본값(식비)을 쓴다. 기존 규칙·알림은 null로 남는다.
alter table public.bank_memo_rules
  add column category text null
    check (category is null or category in ('식비', '생활', '유흥', '깨비', '주거', '기타'));

alter table public.bank_notifications
  add column category text null
    check (category is null or category in ('식비', '생활', '유흥', '깨비', '주거', '기타'));

commit;
