begin;

-- 앱은 3인자 update_electric_reading(uuid, numeric, date)만 쓴다(Task 40, 운영 확인 2026-11-02).
-- 배포 순서 때문에 남겨 두었던 2인자 함수를 지운다.
drop function if exists public.update_electric_reading(uuid, numeric);

commit;
