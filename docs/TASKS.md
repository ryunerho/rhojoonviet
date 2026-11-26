# 작업 목록

이 문서는 운영 중인 앱의 현재 작업 단위를 관리한다. 한 번에 하나의 task만 구현하고 완료 기준을 검증한 뒤 다음 task로 이동한다.

- Task 1~83은 `docs/TASKS_ARCHIVE.md`로 옮겼다. 필요한 Task만 `grep -n '^### Task' docs/TASKS_ARCHIVE.md`로 찾아 범위를 읽는다.
- 이 파일에는 최근 Task를 대략 10개만 둔다. 넘으면 오래된 것부터 보관본 끝으로 옮긴다.

## Source에서 개발·운영 관리

### Task 84: 저장용 환율 — 열 때 항상 조회, 저장 직전 60초 넘었으면 다시 조회 (2026-11-06)

- 배경: Task 83에서 확정한 환율 규칙을 코드에 반영한다(아키텍처 리뷰 "저장용 환율" 후보). 지금은 입력 화면을 열어도 60초 이내면 조회하지 않고, 저장할 때는 환율을 받는 중이면 막기만 한다. 시트를 열고 오래 입력하면 오래된 환율로 저장된다. 열 때 받는 동안 저장 버튼이 꺼져 있어 저장도 늦어진다.
- 범위: `lib/client/rate-keeper.ts`(새 파일, React 없는 환율 보관 module), `components/settings/app-settings-provider.tsx`, `components/forms/use-spending-form.ts`, `components/calendar/use-bank-notification-quick-register.ts`, `components/electric/electric-view.tsx`, `scripts/domain-smoke-test.cjs`. API·DB·계산 함수 변경 없음.
  1. 입력 화면(입력 시트, 전기 탭)을 열면 60초와 상관없이 조회한다(첫 조회 중이면 그 결과를 쓴다).
  2. 저장 직전: 조회 중이면 그 결과를 기다리고, 마지막 조회가 60초를 넘었으면 다시 받은 뒤 그 환율로 금액을 계산해 저장한다. 60초 이내면 다시 받지 않는다.
  3. 조회 중에도 저장 버튼을 막지 않는다(누르면 위 2번대로 기다린 뒤 저장).
  4. 환율을 받지 못하면: 입력 시트는 기존 "응답 없음" 처리와 같이 오프라인 보관함으로, 알림 등록·전기 탭은 오류 문구.
  - 앱 복귀(visibility) 시 60초 기준 조회, 계산 탭 새로고침 버튼은 그대로.
- 완료 기준: `npm run verify:isolated` 통과. rate keeper를 가짜 fetch·시계로 동작 테스트(열 때 조회, 60초 이내 재사용, 60초 초과 재조회, 조회 중 공유, 실패, stale 폴백). 입력 시트·알림 등록이 저장 직전 새 환율로 저장하는지 훅 테스트.
- 결과(커밋 `af7bad1`, 운영 배포·smoke 확인 기록은 `e25d355`): `lib/client/rate-keeper.ts`(React 없는 환율 보관: 열 때 조회·60초 기준 재사용·조회 공유·실패 시 null)를 만들고 설정 provider를 연결했다. provider interface는 `refreshRatesIfOld`를 빼고 `refreshRatesOnOpen`·`ratesForSaving`을 더했다. 입력 시트·알림 바로 등록·전기 탭(교체 확인 저장 포함)은 열 때 조회하고, 저장 직전 `ratesForSaving()` 환율로 금액을 계산해 저장한다. 조회 중에도 저장 버튼을 막지 않는다. 입력 시트에서 환율을 못 받으면 기존 "응답 없음"과 같이 오프라인 보관함으로 보낸다.
- 검증: `npm run verify:isolated` exit 0. 도메인 100개(Task 67 source-regex 테스트를 rate keeper 동작 테스트로 교체, Task 68 전기·Task 78 알림 등록 테스트를 새 흐름에 맞춤), route 41.
- 미실행: 운영 배포·실기기 확인 없음. 입력 시트 저장 흐름은 훅 동작 테스트가 아니라 source 확인만(후보 "저장 경로 합치기"에서 동작 테스트로 바꿀 예정). 60초 넘게 입력하면 미리보기 금액과 저장 금액이 조금 다를 수 있다. 저장 완료 팝업은 금액을 보여 주지 않고, 달력 목록은 실제 저장 값(캐시 반영)을 보여 준다(코드로 확인).

### Task 85: 거래 기록 module 1a — 저장 금액 규칙을 한 곳에 모으기 (2026-11-06)

- 배경: 아키텍처 계획 2번(거래 기록 module)의 첫 단계. 거래 저장 금액 6필드(`amountVnd`·`amountKrw`·`inputCurrency`·`inputAmount`·`inputToKrw`·`vndToKrw`)를 만들고 검사하는 코드가 7곳에 흩어져 있다. `isPositiveCurrencyAmount` 3벌, `isPositiveInteger` 2벌, 환율 regex 여러 벌, 레거시 `inputToKrw` 대체값 2벌, insert 컬럼 목록 2벌.
- 범위: `lib/transactions/transaction-record.ts`(새 파일), `scripts/domain-smoke-test.cjs`, `GLOSSARY.md`(새 파일, 용어 "거래 기록"). **기존 호출 코드는 바꾸지 않는다(동작 변화 없음).** 서버 사용은 1b, 클라이언트 사용·캐시 불일치 수정은 1c.
  - 새 module: 금액·환율 형식 검사, 금액 6필드 검사, 저장 금액 계산(`calculateTransactionAmounts` 사용), 레거시 `inputToKrw` 대체값, insert 행 변환, 저장 응답 select 문자열.
- 완료 기준: `npm run verify:isolated` 통과. 새 module 동작 테스트가 지금 route·offline-sync·quick-register의 결과와 같은 값을 내는지 확인.
- 결과(앱 변경은 `feat:` 커밋, 이 기록은 `docs:` 커밋): `lib/transactions/transaction-record.ts`를 만들었다. 기존 호출 코드는 바꾸지 않았다(동작 변화 없음).
  - 내용: 저장 응답 select 문자열(`TRANSACTION_RECORD_SELECT`), 형식 검사(`isPositiveIntegerAmount`·`isPositiveCurrencyAmount`·`isStoredRate`), 금액 4필드 검사(`validateTransactionAmountFields`, POST·PATCH 공통 문구), 환율 2필드 검사(`validateTransactionRateFields`, POST용), 옛 거래 입력 통화 환율 대체값(`resolveStoredInputToKrw`), 저장 금액 6필드 계산(`buildTransactionRecordAmounts`), insert 행 변환(`toTransactionInsertRow`).
  - `GLOSSARY.md`를 새로 만들고 "거래 기록" 용어를 등록했다.
  - 1b·1c로 옮길 때 고를 차이(지금 코드끼리 다름):
    1. `buildTransactionRecordAmounts`는 반올림해 0이 되는 금액이면 null을 준다. 지금 알림 바로 등록·입력 시트는 "0"을 그대로 보내고 서버가 400으로 거부한다.
    2. 정수 금액 검사: 거래 route는 앞자리 0·자릿수 제한 없음(`/^\d+$/`), offline-sync route는 `^[1-9]\d{0,17}$`(DB numeric(18,0)). module은 거래 route 규칙을 따랐다.
    3. 수정 시트의 `isUsableRate`는 공백을 잘라 내고 소수 자릿수 제한이 없다. module의 `isStoredRate`는 둘 다 허용하지 않는다(거래 route와 같음).
- 검증: `npm run verify:isolated` exit 0, lint 경고 0. 도메인 101개(100 → 101, 새 1개: 형식 검사, 금액·환율 필드 문구, 옛 거래 대체값, 저장 금액 계산이 서버 검사를 통과하고 알림 바로 등록·오프라인 동기화 결과와 같은지, insert 행이 지금 두 API 열과 같은지, select 문자열이 POST route와 같은지). PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 새 module을 쓰는 코드가 아직 없어서 운영 동작은 바뀌지 않는다. 운영 배포 후 확인할 동작 변화도 없다.

### Task 86: 거래 기록 module 1b — 서버 route가 module 사용 (2026-11-06)

- 배경: 아키텍처 계획 2번의 두 번째 단계. Task 85에서 만든 `lib/transactions/transaction-record.ts`를 서버 쪽이 쓰게 해서 금액·환율 검사와 insert 열 목록의 복사본을 없앤다.
- 범위: `app/api/transactions/route.ts`, `app/api/transactions/[id]/route.ts`, `app/api/transactions/offline-sync/route.ts`, `lib/transactions/offline-sync.ts`, `lib/transactions/transaction-record.ts`, `scripts/domain-smoke-test.cjs`. 클라이언트(입력 시트·알림 등록·수정 시트)와 캐시 불일치 수정은 1c.
- 사용자 결정(2026-11-06, Task 85의 차이 3개):
  1. 정수 금액 검사는 DB numeric(18,0)에 맞춰 `^[1-9]\d{0,17}$`로 통일한다. 거래 저장·수정 API에서 19자리 이상은 DB 오류(500) 대신 400이 된다. 앞자리 0은 지금도 금액 일치 검사에서 400이고 문구만 "VND/KRW 금액을 확인해 주세요."로 바뀐다.
  2. 반올림해 0원이 되는 금액은 거부한다. 서버는 지금도 400이라 서버 동작은 그대로다.
  3. 환율 형식은 서버 규칙(공백 불허, 소수 8자리)을 유지한다. 서버 동작은 그대로이고, 수정 시트 `isUsableRate`는 1c에서 맞춘다.
- 완료 기준: `npm run verify:isolated` exit 0, lint 경고 0, 기존 route 테스트 통과. 도메인 테스트에서 세 API를 직접 호출해 검사 결과(상태 코드·문구·insert 행)를 module 규칙과 대조한다.
- 결과(앱 변경은 `feat:` 커밋, 이 기록은 별도 `docs:` 커밋으로 나눈다):
  - 거래 저장 API(`transactions/route.ts`): 금액 4필드·환율 2필드 검사를 `validateTransactionAmountFields`·`validateTransactionRateFields`로, insert 열 목록을 `toTransactionInsertRow`로, select 문자열을 `TRANSACTION_RECORD_SELECT`로 바꿨다. 로컬 `isPositiveInteger`·`isPositiveCurrencyAmount`를 지웠다. 검사 순서와 오류 문구는 그대로다.
  - 거래 수정 API(`[id]/route.ts`): 금액 4필드 검사, 옛 거래 입력 통화 환율 대체값(`resolveStoredInputToKrw`), select 문자열을 module로 바꿨다. 로컬 헬퍼 2개를 지웠다.
  - 오프라인 동기화 API·`lib/transactions/offline-sync.ts`: `isPositiveIntegerAmount`·`isPositiveCurrencyAmount`·insert 행을 module 것으로 바꿨다.
  - module `isPositiveIntegerAmount`를 `^[1-9]\d{0,17}$`로 바꿨다(결정 1).
  - 동작 변화: 거래 저장·수정 API에 19자리 이상 VND/KRW 금액이 오면 DB 오류(500) 대신 400 "VND/KRW 금액을 확인해 주세요."를 준다. 앞자리 0 금액은 400 그대로이고 문구만 금액 일치 문구에서 위 문구로 바뀐다. 결정 2·3은 서버 동작이 그대로다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0, `npx tsc --noEmit -p .` exit 0. 도메인 102개(101 → 102, 새 1개 "Task 86": 세 API를 직접 호출해 insert 행·select·옛 VND 거래 대체값이 module과 같은지, 19자리·앞자리 0·0원·공백 환율·소수 9자리 환율이 DB 호출 없이 400인지, 오프라인 동기화 0원 금액이 insert 없이 400인지). Task 85 테스트는 정수 규칙(18자리, 앞자리 0 불허)과 select 복사본 없음 확인으로 고쳤다. PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 운영 배포 후 실제 저장·수정·오프라인 동기화는 하지 않았다(로그인 후 쓰기라 smoke 범위 밖). 클라이언트 쪽 module 사용과 캐시 불일치 수정은 1c.

### Task 87: 거래 기록 module 1c — 클라이언트가 module 사용, 수정 후 캐시·DB 불일치 수정 (2026-11-06)

- 배경: 아키텍처 계획 2번의 마지막 단계. 입력 시트·알림 바로 등록·수정 시트가 저장 금액을 각자 계산하고, 수정 후 캐시가 옛 거래의 입력 통화 환율을 `null`로 넣어 DB와 달랐다(`use-transaction-edit.ts:99`, 서버는 대체값을 저장).
- 범위: `components/transactions/use-transaction-edit.ts`, `components/transactions/transaction-edit-sheet.tsx`, `components/forms/use-spending-form.ts`, `lib/bank-notification/quick-register.ts`, `lib/transactions/transaction-record.ts`(주석·매개변수 타입), `scripts/domain-smoke-test.cjs`.
- 완료 기준: `npm run verify:isolated` exit 0, lint 경고 0. 수정 후 캐시 값이 서버 `resolveStoredInputToKrw`와 같은지 hook을 실행해 확인한다.
- 결과(앱 변경은 `fix:` 커밋, 이 기록은 별도 `docs:` 커밋으로 나눈다):
  - 수정 후 캐시: `inputToKrw`를 `resolveStoredInputToKrw`로 채운다. 옛 VND 거래는 `vnd_to_krw`, 옛 KRW 거래는 `1`, 그 밖의 옛 거래는 `null`로 서버가 DB에 저장하는 값과 같다. 다시 불러오기 전에도 캐시와 DB가 맞는다.
  - 입력 시트·알림 바로 등록: 저장 금액 6필드를 `buildTransactionRecordAmounts`로 만든다. 따로 계산하던 `amountKrw`(`convertCurrencyToKrw`)와 `calculateTransactionAmounts` 결과가 하나로 합쳐졌다(값은 같다).
  - 수정 시트: 로컬 `isUsableRate`(공백 자름, 소수 자릿수 제한 없음)를 module `isStoredRate`로, 옛 거래 대체값을 `resolveStoredInputToKrw`로, 금액 계산을 `buildTransactionRecordAmounts`로 바꿨다(Task 86 결정 3).
  - 동작 변화(Task 86 결정 2): 반올림해 0원이 되는 금액은 서버에 보내지 않는다. 입력 시트는 "입력 금액을 확인해 주세요."를 보이고, 알림 바로 등록은 draft를 만들지 않아 기존 환율 안내 문구를 보이며, 수정 시트는 저장 버튼이 꺼진다. 전에는 서버로 보내 400을 받았다. 저장 가능한 금액의 값은 그대로다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0, `npx tsc --noEmit -p .` exit 0. 도메인 103개(102 → 103, 새 1개 "Task 87": 수정 hook을 실행해 옛 VND·KRW·기타 통화·환율 있는 거래 4경우의 캐시 `inputToKrw`가 `resolveStoredInputToKrw`와 같은지, 알림 바로 등록 0원·잘못된 환율이 draft 없음인지, 입력 시트·수정 시트가 module을 쓰고 복사본이 없는지). 옛 hook으로 돌리면 이 테스트가 `null !== '0.055'`로 실패하는 것을 확인했다. PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 입력 시트·수정 시트 화면 저장 흐름은 동작 테스트가 아니라 source 확인이다(4번 save gateway에서 동작 테스트로 바꿀 예정). 운영에서 실제 저장·수정은 하지 않았다. iPhone 실기기 미검증.

### Task 88: 전기 기록 module — 월 조회·단가 설정 조회·기본 단가를 한 곳에 모으기 (2026-11-06)

- 배경: 아키텍처 계획 3번. 전기 기록 조회·저장 API(`electric-readings/route.ts`)와 수정·삭제 API(`[id]/route.ts`)에 조회 열 문자열, 월 조회(`fetchMonthRows`), 단가 설정 조회가 따로 복사돼 있었다. 기본 단가 `"4400"` 리터럴도 6곳에 있었다.
- 범위: `lib/electric/electric-record-store.ts`(새 파일), `lib/electric/constants.ts`, `lib/electric/calculations.ts`, `app/api/electric-readings/route.ts`, `app/api/electric-readings/[id]/route.ts`, `app/api/settings/route.ts`, `components/electric/electric-view.tsx`, `GLOSSARY.md`, `scripts/domain-smoke-test.cjs`. POST의 환율 2개 혼용(아래 미결정)은 동작이 바뀌므로 이번 범위에서 뺐다.
- 완료 기준: `npm run verify:isolated` exit 0, lint 경고 0, 기존 전기 테스트 통과. 응답·오류 문구·DB 조회 순서가 전과 같음을 테스트로 확인한다.
- 결과(앱 변경은 `chore:` 커밋, 이 기록은 별도 `docs:` 커밋으로 나눈다):
  - 새 module `electric-record-store.ts`: `ELECTRIC_READING_SELECT`, `fetchElectricMonthRows`, `fetchElectricityRateSettings`, `toElectricityRateSettings`(설정 행 → 단가 설정, 행이 없으면 기본 단가), `respondWithElectricMonth`(그 달 기록 → 단가 설정 순서로 읽고 전기 탭 응답을 만든다. 오류 문구는 기존 두 문구 그대로).
  - 전기 API 4개 메서드(GET·POST·PATCH·DELETE)의 응답 끝부분과 두 route의 로컬 조회 함수·조회 열 복사본을 지웠다.
  - 기본 단가는 `DEFAULT_ELECTRICITY_RATE_SETTINGS`(`lib/electric/constants.ts`) 하나만 쓴다. 쓰이지 않게 된 `ELECTRIC_RATE_VND_PER_KWH`는 지웠다. 설정 API도 `toElectricityRateSettings`를 쓴다.
  - 동작 변화 없음. `[id]/route.ts`의 Supabase 미설정 분기(도달할 수 없던 코드)가 없어졌다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0, `npx tsc --noEmit -p .` exit 0. 도메인 104개(103 → 104, 새 1개 "Task 88": 월 응답이 `buildElectricReadingsResponse` 결과와 같은지, 기록 → 설정 조회 순서, 기록 오류·설정 오류 500 문구, 기록 오류 뒤 설정을 읽지 않는지, 삭제 API 실제 호출 응답과 조회 순서, 설정 행이 없을 때 기본 단가, route에 조회 복사본이 없고 `"4400"`이 constants에만 있는지). PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 남긴 문제(Task 89에서 처리): 전기 기록 저장(POST)은 `vnd_to_krw`에 클라이언트가 보낸 환율을 저장하고, 단가 VND 환산(`rate_vnd_per_unit`)에는 서버가 새로 받은 VND 환율을 쓴다(`route.ts` 단가 계산부). 한 기록에 VND 환율이 2개 섞인다. 새 기록의 요금은 `rate_amount_per_unit`·`rate_to_krw`로 계산하므로 금액 영향은 옛 호환 열 `rate_vnd_per_unit`에 한정된다.
- 미실행: 운영에서 실제 전기 저장·수정·삭제는 하지 않았다. iPhone 실기기 미검증.

### Task 89: 전기 기록 저장이 VND 환율 하나만 쓰기 (2026-11-06)

- 배경: Task 88에서 남긴 문제. 전기 기록 저장(POST)은 `vnd_to_krw`에 앱이 보낸 환율을 저장하면서, 단가의 VND 환산(옛 호환 열 `rate_vnd_per_unit`)에는 서버가 새로 받은 VND 환율을 썼다. VND 단가도 KRW를 거쳐 되돌려서, 설정 시점 환율(`rate_to_krw`)과 서버 환율이 다르면 4,400 VND 단가가 다른 값(예: 5,000)으로 저장될 수 있었다.
- 사용자 결정(2026-11-06): 권장안대로 한 기록에 VND 환율 하나만 쓴다.
- 범위: `lib/electric/calculations.ts`(`electricRateVndPerUnit` 추가), `app/api/electric-readings/route.ts`, `scripts/domain-smoke-test.cjs`.
- 완료 기준: `npm run verify:isolated` exit 0, lint 경고 0. 앱 환율과 서버 환율이 다른 저장 요청에서 `rate_vnd_per_unit`이 기록의 환율로만 계산되는지 저장 API를 호출해 확인한다.
- 결과(앱 변경은 `fix:` 커밋, 이 기록은 별도 `docs:` 커밋으로 나눈다):
  - `electricRateVndPerUnit`: VND 단가는 입력값 그대로, 다른 통화 단가는 단가 환율로 KRW를 구한 뒤 그 기록의 `vnd_to_krw`(앱이 저장 직전에 받은 환율, 60초 규칙)로 VND로 바꾼다.
  - 저장 API가 이 함수를 쓴다. 서버 환율 조회는 그대로 남는다(단가 설정에 환율이 없을 때 `rate_to_krw`로 쓰기 때문). `rate_to_krw`·`vnd_to_krw`·`rate_amount_per_unit` 저장값은 바뀌지 않는다.
  - 영향: 새로 저장하는 기록의 `rate_vnd_per_unit`만 바뀐다. 요금 계산은 `rate_amount_per_unit`·`rate_to_krw`가 있으면 그것을 쓰므로 새 기록의 화면 금액은 그대로다. 이미 저장한 기록은 다시 계산하지 않는다(D-014).
- 검증: `npm run verify:isolated` exit 0, lint 경고 0, `npx tsc --noEmit -p .` exit 0. 도메인 105개(104 → 105, 새 1개 "Task 89": VND 단가 그대로, USD 단가 환산, 잘못된 단가 빈 값, 저장 API에서 앱 환율 0.0055·서버 환율 0.005·설정 환율 0.0056일 때 VND 단가 4400·USD 단가가 기록 환율로만 환산되는지). 옛 계산으로 돌리면 이 테스트가 `'5000' !== '4400'`으로 실패하는 것을 확인했다. PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 운영에서 실제 전기 저장은 하지 않았다. 운영 DB에 이미 섞인 값으로 저장된 기록이 있는지는 조회하지 않았다(재계산하지 않으므로 고치지 않는다).

### Task 90: 화면 저장 경로를 하나의 client module로 모으기 (2026-11-06)

- 배경: 아키텍처 계획 4번. 입력 시트(`components/forms/use-spending-form.ts`), 알림 바로 등록(`components/calendar/use-bank-notification-quick-register.ts`), 거래 수정·삭제(`components/transactions/use-transaction-edit.ts`)가 거래 API 호출, 오류 응답 해석, 이미 처리된 알림(409 `BANK_NOTIFICATION_NOT_PENDING`) 처리, 저장 후 캐시 반영을 각자 반복한다. 오프라인 보관함으로 보낼지 정하는 판단(`responseReceived`)이 입력 시트 안에 숨어 있고, 이 흐름에는 hook을 실행하는 동작 테스트가 일부(바로 등록·수정 캐시)만 있다.
- 범위: 새 client module(`lib/client/transaction-save-gateway.ts`), 위 hook 3개, `scripts/domain-smoke-test.cjs`. 서버 API·DB·의존성은 바꾸지 않는다.
- 완료 기준: `npm run verify:isolated` exit 0, lint 경고 0. 세 흐름을 hook 실행 동작 테스트로 확인한다(성공·409·네트워크 실패→보관함·서버 오류). 동작이 바뀌는 항목은 사용자 결정을 받아 기록한다.
- 사용자 결정(2026-11-06, 권장안 채택):
  1. 저장·수정 요청이 2xx인데 응답 본문을 읽지 못하면 세 화면 모두 저장된 것으로 본다. 이전에는 입력 시트·수정 시트가 실패로 표시했고, 입력 시트는 다시 누르면 새 ID로 같은 거래가 한 번 더 저장될 수 있었다(알림 바로 등록은 이미 성공 처리).
  2. 응답을 받지 못했거나 오류 응답 본문을 읽지 못하면 한국어 기본 문구("저장에 실패했습니다." / "수정에 실패했습니다." / "삭제에 실패했습니다.")를 보여준다. 이전에는 알림으로 연 입력 시트·수정·삭제에서 브라우저 영어 오류("Load failed", "Unexpected token …")가 그대로 나왔다. 서버가 보낸 오류 문구는 이전처럼 그대로 보여준다.
- 결과(앱 변경은 `fix:` 커밋, 이 기록은 별도 `docs:` 커밋으로 나눈다):
  - 새 `lib/client/transaction-save-gateway.ts`: `saveNewTransaction(draft)`, `saveTransactionEdit(transaction, edit)`, `deleteTransaction(transaction)`. API 호출, 응답 해석, 409 판별, 캐시 반영을 맡고 결과를 `ok` / `notificationUnavailable` / `rejected` / `noResponse` 네 종류로 돌려준다.
  - 입력 시트: `responseReceived` 변수를 없앴다. 결과가 `noResponse`이거나 저장 직전 환율을 받지 못했을 때만 오프라인 보관함으로 보낸다(같은 `clientTransactionId`라 서버가 이미 저장했어도 동기화에서 중복되지 않는다). 알림 모드에서는 이전처럼 보관함에 넣지 않는다.
  - 알림 바로 등록·수정·삭제 hook에서 fetch·응답 파싱·캐시 복사 코드가 빠졌다. 화면 문구와 목록 처리 흐름은 위 결정 외에는 그대로다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0, `npx tsc --noEmit -p .` exit 0. 도메인 106개(105 → 106, 새 1개 "Task 90": 입력 시트 성공·2xx 본문 없음·응답 없음→보관함·환율 없음→보관함·보관함 불가 문구·서버 오류 2가지·알림 409·알림 응답 없음, 바로 등록 2xx 본문 없음, 수정 실패 3가지·2xx 본문 없음·월 변경 캐시 비우기, 삭제 4가지, 세 hook에 fetch·캐시 복사본이 없는지). 기존 바로 등록·수정 harness는 gateway를 같은 가짜 fetch·캐시로 불러오게 바꿨다. 세 hook을 이전 코드로 돌리고 같은 가짜 fetch·캐시를 주면 이 테스트가 "2xx 본문 없음" 단계에서 실패하는 것을 확인했다. PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 운영에서 실제 저장·수정·삭제·오프라인 보관은 하지 않았다. iPhone Safari·설치형 PWA 실기기 미검증.

### Task 91: 표시 금액 계산을 하나의 module로 모으기 (2026-11-06)

- 배경: 아키텍처 계획 5번. 표시 금액을 소수 4자리 정수(BigInt)로 바꾸는 `parseAmountScaled`와 되돌리는 문자열 변환이 `lib/transactions/display-amount.ts`, `lib/calendar/transactions.ts`(2벌), `lib/analytics/summary.ts`, `lib/analytics/comparison.ts`에 같은 코드로 복사돼 있다. 한 곳만 고치면 달력·분석 합계가 서로 어긋날 수 있다.
- 범위: `lib/transactions/display-amount.ts`에 공용 함수를 두고 나머지 세 파일이 쓰게 한다. `scripts/domain-smoke-test.cjs`. 화면·서버 API·DB·의존성은 바꾸지 않는다. 다른 파일이 쓰는 export 이름은 그대로 둔다.
- 완료 기준: `npm run verify:isolated` exit 0, lint 경고 0. 표시 금액 결과가 바뀌지 않는다(기존 테스트 그대로 통과). 소수·잘못된 값·자릿수 경계를 공용 함수 테스트로 확인하고, 세 파일에 복사본이 없는지 확인한다.
- 결과(앱 변경은 `refactor`성 정리라 `chore:` 커밋, 이 기록은 별도 `docs:` 커밋으로 나눈다):
  - `lib/transactions/display-amount.ts`에 `DISPLAY_AMOUNT_SCALE`, `parseDisplayAmountScaled`, `formatDisplayAmountScaled`, `compareDisplayAmounts`를 두고 `sumDisplayCurrencyAmounts`도 이 함수로 계산한다.
  - `lib/calendar/transactions.ts`(`parseAmountScaled`·`sumAmountStrings`·`sumColorBasisAmounts` 안의 복사본), `lib/analytics/summary.ts`(`parseAmountScaled`·`formatAmountScaled`·`compareIntegerStrings`), `lib/analytics/comparison.ts`(`parseAmountScaled`, 일평균 문자열 변환)의 복사본을 지웠다. 다른 파일이 쓰는 export 이름(`sumTransactions`, `sumColorBasisAmounts`, `getTransactionAmount`, `sumCurrencyAmounts`, `getDailyAverage` 등)은 그대로다.
  - 동작 변화 없음. 화면·서버 API·DB·의존성 변경 없음.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0, `npx tsc --noEmit -p .` exit 0. 도메인 107개(106 → 107, 새 1개 "Task 91": 공용 함수의 변환·되돌리기, 합계에서 빠지는 값 8가지, 0.1+0.2=0.3, 비교, 같은 거래의 달력 합계 = 분석 분류별 합의 합, 주거 제외 색 기준, USD·CLF 일평균, 세 파일에 복사본이 없는지). 일회성 확인(커밋하지 않음): HEAD 코드와 새 코드를 무작위 거래 3,000묶음(통화 6개, 잘못된 금액 포함)으로 7개 함수(`sumTransactions`, `sumColorBasisAmounts`, `buildDailyColorAverageBasis`, `summarizeByCategory`, `sumCurrencyAmounts`, `getDailyAverage`, `getDailyAmountTone`)에 넣어 21,000번 비교해 모두 같았다. PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 운영 화면에서 달력·분석 금액을 직접 보지는 않았다(표시 결과가 같다는 것은 위 비교로 확인). iPhone Safari·설치형 PWA 실기기 미검증.
- 남긴 것(이번 범위 밖, 바꾸지 않음): `formatCalendarAmount`는 소수가 있는 금액의 짧은 표시(예: `1.2k`)를 `Number`로 계산한다. 표시용 반올림이라 저장 금액에는 영향이 없다. `lib/fx/money.ts`의 USD 센트 계산(`USD_AMOUNT_SCALE`)은 단위가 달라 합치지 않았다.

### Task 92: 전기 화면 저장을 controller hook으로 분리 (2026-11-06)

- 배경: 아키텍처 계획 6번(큰 화면 controller 분리). 크기 비교: `electric-view.tsx` 833줄·상태 20개·서버 쓰기 4곳(단가 저장, 기록 저장, 수정, 삭제), `database-view.tsx` 700줄·서버 요청 4곳(Excel 다운로드·미리보기·반영, 검색), `calendar-view.tsx` 809줄·서버 요청 0곳(이미 hook으로 나뉨). 전기 화면의 쓰기 4곳은 응답 본문을 확인 없이 읽어, 연결이 끊기거나 오류 페이지가 오면 브라우저 영어 오류가 보이고 저장 성공 응답을 못 읽으면 실패로 표시한다(Task 90 이전의 거래 저장과 같은 문제).
- 사용자 결정(2026-11-06, 권장안 채택): 전기 화면 먼저 하고 설정 탭(`database-view.tsx`)은 다음 task로 한다. 달력 화면은 분리하지 않는다. 전기 화면에도 Task 90의 응답 규칙(한국어 기본 문구, 2xx면 저장된 것으로 보고 본문이 없으면 전기 기록을 다시 불러온다)을 적용한다.
- 범위: 새 `lib/client/api-request.ts`(요청·응답 읽기 공용), 새 `lib/client/electric-save-gateway.ts`, 새 `components/electric/use-electric-mutations.ts`, `components/electric/electric-view.tsx`, `lib/client/transaction-save-gateway.ts`(공용 요청 함수 사용), `scripts/domain-smoke-test.cjs`. 서버 API·DB·의존성·화면 모양은 바꾸지 않는다.
- 완료 기준: `npm run verify:isolated` exit 0, lint 경고 0. 전기 저장·교체 확인·수정·삭제·단가 저장을 hook 실행 동작 테스트로 확인한다(성공, 409 두 종류, 응답 없음, 서버 오류, 2xx 본문 없음, 저장 직전 환율). Task 90 테스트는 그대로 통과한다.
- 결과(앱 변경은 `fix:` 커밋, 이 기록은 별도 `docs:` 커밋으로 나눈다):
  - 새 `lib/client/api-request.ts`: `requestApi`(응답 없음은 예외 대신 `noResponse`, 본문을 못 읽으면 빈 객체), `jsonRequest`, `apiErrorMessage`. `lib/client/transaction-save-gateway.ts`도 이 함수를 쓰도록 바꿨다(동작 그대로, Task 90 테스트 그대로 통과).
  - 새 `lib/client/electric-save-gateway.ts`: `saveElectricityRate`, `saveElectricReading`(같은 날 기록이 있으면 `readingExists`, 교체 시 `replaceExisting`), `updateElectricReading`(날짜 중복은 `dateExists`), `deleteElectricReading`.
  - 새 `components/electric/use-electric-mutations.ts`(controller hook): 저장 중 상태(`saving`·`rateSaving`·`mutatingId`), 결과 문구, 교체 확인, 수정 팝업, 완료 팝업, 두 번 탭 막기, 저장 직전 환율(`ratesForSaving`)을 맡는다. 화면은 입력값·선택만 갖고 콜백으로 입력칸을 비운다.
  - `electric-view.tsx` 833줄 → 650줄. 화면 모양·문구·버튼 비활성 조건은 그대로다.
  - 바뀐 동작(사용자 결정): 응답 없음·읽을 수 없는 오류는 한국어 기본 문구("저장에 실패했습니다." / "수정에 실패했습니다." / "삭제에 실패했습니다." / "전기 단가를 저장하지 못했습니다."). 2xx인데 본문을 못 읽으면 저장된 것으로 보고 전기 기록을 다시 불러온다. 저장 뒤 다시 불러오기가 실패해도 저장 실패로 바꾸지 않는다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0, `npx tsc --noEmit -p .` exit 0. 도메인 108개(107 → 108, 새 1개 "Task 92": 저장 성공·2xx 본문 없음→다시 불러오기·환율 없음, 같은 날 409→교체 확인→교체 저장, 교체 중 또 바뀜, 저장 중 취소 무시·두 번 저장 무시, 저장 실패 3가지, 수정 빈 값 2가지·날짜 중복·서버 오류·연결 실패·읽을 수 없는 오류가 모두 수정 팝업으로 가는지, 수정 성공, 삭제 4가지, 단가 저장 성공·실패 3가지, 화면에 fetch·응답 해석이 없는지). 기존 문자열 검사 4곳(날짜 중복 팝업, 수정 오류 팝업, 저장 직전 환율, 삭제 완료 팝업)을 이 동작 테스트로 옮겼다. 공용 요청 함수를 이전 규칙(본문을 못 읽으면 예외)으로 잠시 바꾸면 Task 92 테스트가 "2xx 본문 없음" 단계에서 실패하는 것을 확인하고 되돌렸다. PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 운영에서 실제 전기 저장·교체·수정·삭제·단가 저장은 하지 않았다. iPhone Safari·설치형 PWA 실기기 미검증.
- 남긴 것: 설정 탭(`database-view.tsx`)의 Excel 다운로드·미리보기·반영·검색은 Task 93으로 한다(사용자 결정). 전기 조회 hook(`use-electric-readings.ts`)도 오류 응답 본문을 확인 없이 읽는다(읽기 전용이라 이번 범위 밖, 바꾸지 않음).

### Task 93: 설정 탭 Excel·검색을 controller hook으로 분리 (2026-11-06)

- 배경: 아키텍처 계획 6번의 남은 화면(Task 92에서 사용자가 "설정 탭은 다음 task"로 정함). `database-view.tsx` 700줄 안에 Excel 다운로드·미리보기·반영, 메모 검색 요청 4곳이 그대로 있다. 오류 응답 본문을 확인 없이 읽어 연결이 끊기거나 오류 페이지가 오면 브라우저 영어 오류가 보이고, Excel 반영이 성공했는데 응답을 못 읽으면 실패로 표시하고 달력·분석 캐시도 비우지 않는다.
- 사용자 결정(2026-11-06, 권장안 채택):
  1. Excel 반영이 2xx인데 응답 본문을 못 읽으면 반영 완료로 처리한다(캐시 비우기, 달력 동기화 알림, 검색 갱신). 건수를 모르므로 "반영했습니다."만 보여준다.
  2. Excel 반영 요청 뒤 응답을 못 받으면(반영 여부를 모름) 달력·분석 캐시를 비우고 "Excel 반영 결과를 확인하지 못했습니다. 달력에서 반영 여부를 확인해 주세요."를 보여준다. 미리보기는 남겨 다시 누를 수 있다. 서버가 미리보기 때의 기존 건수를 확인하므로(`p_expected_existing_count`) 다시 반영해도 두 번 들어가지 않는다.
  3. 그 밖의 연결 실패·읽을 수 없는 오류는 Task 90·92와 같이 한국어 기본 문구를 쓴다.
- 범위: 새 `lib/client/db-excel-gateway.ts`, 새 `components/database/use-transactions-excel.ts`, 새 `components/database/use-transaction-search.ts`, `components/database/database-view.tsx`, `lib/client/api-request.ts`(본문 읽기 함수 공개), `scripts/domain-smoke-test.cjs`. 서버 API·DB·의존성·화면 모양은 바꾸지 않는다.
- 완료 기준: `npm run verify:isolated` exit 0, lint 경고 0. Excel 다운로드·미리보기·반영과 검색을 hook 실행 동작 테스트로 확인한다(성공, 서버 오류, 응답 없음, 2xx 본문 없음, 반영 뒤 검색 갱신, 늦게 도착한 검색 응답 무시). 운영에서 실제 Excel 반영은 하지 않는다.
- 결과(앱 변경은 `fix:` 커밋, 이 기록은 별도 `docs:` 커밋으로 나눈다):
  - 새 `lib/client/db-excel-gateway.ts`: `downloadTransactionsExcel`, `previewTransactionsExcel`(2xx라도 본문을 못 읽으면 실패, 저장하지 않으므로), `commitTransactionsExcel`(`ok` 건수 또는 null / `unknown` / `rejected`), `searchTransactionsByMemo`. `lib/client/api-request.ts`의 본문 읽기 함수를 `readApiPayload`로 공개했다(다운로드 오류 응답용).
  - 새 `components/database/use-transactions-excel.ts`: 기간·파일·미리보기·반영 확인, 세 요청의 진행 상태·결과 문구, 통화 변경 시 미리보기 비우기, 반영 뒤 캐시 비우기·달력 동기화 알림.
  - 새 `components/database/use-transaction-search.ts`: 검색어·결과·진행 상태, 늦게 도착한 응답 무시(요청 번호), 통화 변경 시 결과 비우기, Excel 반영 뒤 검색 갱신(`refreshAfterImport`).
  - `database-view.tsx` 700줄 → 396줄. 화면 모양·문구·버튼 조건은 그대로다. 수정 시트(`useTransactionEdit`) 연결도 그대로다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0, `npx tsc --noEmit -p .` exit 0. 도메인 109개(108 → 109, 새 1개 "Task 93": 미리보기 성공·실패 3가지, 반영 성공(토큰·캐시·달력 알림·검색 갱신)·2xx 본문 없음·응답 없음(캐시 비우기·미리보기 유지)·거절 2가지, 파일 없음·2MB 초과, 통화 변경, 다운로드 성공·실패 3가지·기간 오류, 검색 성공·빈 검색어·실패 3가지·Supabase 미설정·늦은 응답 무시·반영 뒤 갱신 성공/실패·검색 전 갱신 없음·통화 변경, 화면에 fetch·캐시 처리가 없는지). 기존 문자열 검사(통화 변경 초기화, 검색 memo 파라미터·요청 번호·빈 검색어)를 이 동작 테스트로 옮기고, `clearSearch` 검사는 검색 hook 파일을 읽게 바꿨다. 일회성 확인: 반영 "응답 없음"을 일반 실패로, "2xx 본문 없음"을 실패로 각각 바꾸면 이 테스트가 실패하는 것을 확인하고 되돌렸다. PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 운영에서 실제 Excel 다운로드·미리보기·반영·검색은 하지 않았다(반영은 운영 데이터를 교체한다). iPhone Safari·설치형 PWA 실기기 미검증.
- 남긴 것: 아키텍처 계획 0~6번 완료. 조회 전용 hook(`use-electric-readings.ts` 등)의 오류 응답 읽기는 바꾸지 않았다(Task 92에 기록).

### Task 94: 세션 토큰 사용량 줄이기 — TASKS 보관본 분리·읽기 규칙 (2026-11-08)

- 배경: 11/2~11/8 세션 38개 실측 총 약 195M 토큰, 96%가 대화 재읽기(cache read). 상위 5개 세션이 41%(최대 25.3M: 한 세션에서 Task 4개 연속, 대화 37k→296k). 도구 출력 중 코드 통째 읽기 48%, `TASKS.md`(275KB) 17%, `domain-smoke-test.cjs` 15%.
- 범위: `docs/TASKS.md`(Task 1~83을 분리), 새 `docs/TASKS_ARCHIVE.md`, `CLAUDE.md` §0·§6-1, 로컬 `~/.claude/skills/handover/SKILL.md`(분량 제한, 저장소 밖). 앱 코드·DB·설정 변경 없음.
- 완료 기준: 원본 줄이 두 파일에 빠짐·중복 없이 나뉜다. `TASKS.md`가 40KB 이하이다. CLAUDE.md에 1 Task = 1 세션, 큰 파일 부분 읽기 규칙이 있다.
- 결과: `TASKS.md` 275KB → 36KB(Task 84~93), `TASKS_ARCHIVE.md` 240KB(Task 1~83, 내용 변경 없음). CLAUDE.md §6-1 추가. handover 스킬에 4KB·120줄 이하, 완료 내역은 TASKS 참조로 대체 규칙 추가.
- 원본 대조: 원본과 비교해 보관본 본문·최근 본문이 줄 단위로 같음을 확인(`### Task` 제목 93 + 10 = 103, 원본과 같음).
- 검증: `npm run verify:isolated` exit 0(앱 코드 변경 없음, 문서 변경의 회귀 확인용). 도메인 109, 인증 설정 통과, Origin 47, intake 15, route 41.
- 미실행: 효과(세션당 토큰 감소)는 다음 세션들에서 확인해야 한다.

### Task 95: 운영 설정 조회 응답 시간 측정과 Task 66 읽기 확인 (2026-11-08)

- 배경: 인수인계서 §5 1~2번. 읽기 전용 확인만 한다. 코드·DB·설정은 바꾸지 않는다.
- 범위: 운영 로그인 후 브라우저 개발자 도구 Network 탭으로 `/api/settings` 응답 시간을 화면별로 기록하고, 같은 세션에서 `/api/transactions` 읽기가 되는지 확인한다.
- 완료 기준: 화면별 응답 시간과 읽기 확인 결과가 기록된다. 측정하지 못한 항목은 그대로 적는다.
- 결과:
  - 측정(운영, 로그인 세션, 화면별 1회 값): 달력 200 1.26초, 분석 200 412ms, 설정 200 589ms.
  - 인증 없이 GET 한 `/api/settings`는 401, 0.11~0.41초(5회)였다. DB를 읽기 전 종료되므로 위 측정값과 비교하지 않는다.
  - Task 66 읽기 확인: 로그인 후 달력의 거래 목록이 정상으로 나왔다(`/api/transactions` 성공).
- 미실행: `/api/settings` 호출 건수 전체(화면 이동 중 중복 호출 여부)는 세지 않았다. 측정은 화면당 1회 값이라 표본이 작다. 쓰기 확인(Task 66 쓰기)은 승인 전이라 하지 않았다. iPhone Safari·설치형 PWA는 실기기 미검증.
- 남긴 것: 호출 건수 확인이 필요하면 같은 Network 탭에서 설정 화면 진입·복귀를 여러 번 반복해 건수를 센다.

### Task 96: 조회 hook 오류 응답 읽기 통일 (2026-11-08)

- 배경: 인수인계서 §5 3번. 조회 hook이 응답 본문을 확인 없이 `response.json()`으로 읽는다(`use-monthly-transactions.ts`, `use-electric-readings.ts`, `use-bank-notifications.ts`, `bank-memo-rules-section.tsx` 목록 조회, `app-settings-provider.tsx` 설정 조회·통화 변경). 오류 페이지(HTML)나 연결 끊김이면 "Unexpected token"·"Failed to fetch" 같은 브라우저 영어 오류가 화면에 보일 수 있고, 2xx인데 본문이 비면 전기 화면은 오류 없이 빈 상태로 끝난다.
- 범위: 위 5개 파일, `lib/client/api-request.ts`(필요 시 주석만), `scripts/domain-smoke-test.cjs`. 서버 API·DB·의존성·화면 모양은 바꾸지 않는다.
- 규칙(Task 90·92·93과 같게): 본문은 `readApiPayload`로 읽고 서버 문구가 있으면 그것을, 없으면 한국어 기본 문구를 쓴다. 응답이 없으면 한국어 기본 문구. 조회는 2xx라도 필요한 값이 없으면 실패로 본다. 통화 변경(PATCH)은 쓰기이므로 2xx면 저장으로 보고, 본문이 없으면 요청한 통화를 쓴다.
- 완료 기준: `npm run verify:isolated` exit 0, lint 경고 0. hook 실행 동작 테스트로 서버 오류(HTML 본문), 응답 없음, 2xx 본문 없음을 확인한다.
- 결과(앱 변경은 `fix:` 커밋, 이 기록은 별도 `docs:` 커밋으로 나눈다):
  - 5개 파일의 조회가 `requestApi`(응답 없음 → `noResponse`, 본문은 `readApiPayload`)와 `apiErrorMessage`를 쓴다. `api-request.ts`는 바꾸지 않았다.
  - 2xx라도 필요한 값이 없으면 실패: 월 거래(`transactions` 배열), 전기(`readings` 배열), 분류 대기 알림(`notifications` 배열, 실패 시 보이던 목록 유지), 메모 규칙(`rules` 배열), 설정(`vndToKrw` 문자열, KRW만 남은 환율로 계산하지 않게).
  - 통화 변경(PATCH): 2xx면 저장으로 보고 본문에 통화가 없으면 요청한 통화를 쓴다. 실패·응답 없음은 한국어 문구.
  - 화면 모양·문구·서버 API는 그대로. 알림 무시·메모 규칙 추가/수정/삭제(쓰기)는 바꾸지 않았다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0. 도메인 110개(109 → 110, 새 1개 "Task 96": 위 5곳 각각 HTML 오류 본문·서버 문구·응답 없음·2xx 본문 없음, 알림 401·목록 유지, 메모 규칙 성공, 통화 변경 5가지, 조회 hook에 확인 없는 `.json()` 없음). 기존 문자열 검사 3곳(`fetch(` → `requestApi(`)을 고쳤고, 월 조회·전기 hook 테스트 harness가 `api-request`를 같은 vm context에서 불러오게 했다(실제 네트워크로 나가지 않게). 일회성 확인: 전기 hook의 2xx 본문 검사를 빼면 이 테스트가 실패하는 것을 확인하고 되돌렸다. PWA 문법, build, 인증 설정, Origin 47, intake 15, route 41.
- 미실행: 운영에서 오류 응답을 일부러 만들어 보는 확인은 하지 않았다. iPhone Safari·설치형 PWA 실기기 미검증.

### Task 97: 메모칸 지우기(x) 버튼 (2026-11-16)

- 배경: 사용자 요청. 소비 입력·수정의 메모칸에 글자가 있으면 x 버튼으로 한 번에 지운다.
- 범위: `components/ui/memo-field.tsx`(입력·수정 시트가 함께 쓰는 메모칸), `scripts/domain-smoke-test.cjs`. 서버 API·DB·의존성은 바꾸지 않는다.
- 완료 기준: 메모가 있을 때만 x 버튼이 보이고, 누르면 메모가 비워지며 저장되지는 않는다(저장 버튼을 눌러야 반영). `npm run verify:isolated` exit 0.
- 결과: 메모칸 오른쪽 위에 x 버튼(44px, `aria-label="메모 지우기"`)을 넣었다. 메모가 있을 때만 보이고, 누르면 메모를 비우고 메모칸에 포커스를 둔다. 저장·삭제 중에는 눌리지 않는다. 글자가 버튼 밑으로 들어가지 않게 메모칸 오른쪽 여백을 늘렸다. 버튼이 들어가면서 바깥 `<label>`을 `<div>` + `label htmlFor`로 바꿨다(라벨 연결은 유지). 입력 시트·수정 시트 둘 다 같은 컴포넌트라 함께 적용된다.
- 검증: `npm run verify:isolated` exit 0. 도메인 111개(110 → 111, 새 1개 "Task 97": 빈 메모면 버튼 없음, 누르면 빈 값·포커스, 저장 중 비활성, 44px, 오른쪽 여백, 라벨 연결). build, 인증 설정, Origin 47, intake 15, route 41.
- 미실행: 실제 브라우저 화면 확인은 하지 않았다(자동 테스트는 컴포넌트 구조·동작만 본다). iPhone Safari·설치형 PWA 실기기 미검증. 커밋·push는 승인 전.

### Task 98: 달력 월 조회 1000행 방어 (2026-11-16)

- 배경: 프로젝트 검토에서 나온 개선 1번. 달력 월 조회(`app/api/transactions/calendar/route.ts`)만 한 번에 읽어서, 한 달 거래가 1000건을 넘으면 오류 없이 잘려 합계가 틀릴 수 있었다.
- 범위: 달력 route, `lib/transactions/transaction-lookup.ts`(새 파일), 테스트. 응답 모양·화면·DB는 바꾸지 않는다.
- 완료 기준: 1000건이 넘는 달도 전부 읽고, 확인이 안 되면 일부 데이터 대신 오류를 낸다. `npm run verify:isolated` exit 0.
- 결과: 달력이 분석과 같은 검증된 페이지 읽기(`readTransactionLookupRows`)를 쓴다. 건수가 페이지 사이에 바뀌거나, 페이지가 빠지거나, ID가 중복·누락이면 500 "달력 데이터를 불러오지 못했습니다."로 응답한다. 정렬은 `spent_date` → `created_at` → `id`. 월 범위 조건은 그대로다.
- 검증: 새 테스트 2개("Task 98": 1000건 초과 달 전체 반환, 확인 실패 시 오류). 전체 검증은 Task 102 아래 "공통 검증" 참고.
- 미실행: 실제 Supabase에서 1000건 초과 데이터로 확인하지 않았다(가짜 DB 테스트만).

### Task 99: 거래 조회 코드 중복 제거 (2026-11-16)

- 배경: 개선 2번. 같은 조회 컬럼 목록과 행 변환 함수(`mapTransactionRow`)가 달력·분석·검색 route에 복사돼 있었다.
- 범위: `lib/transactions/transaction-lookup.ts`, 달력·분석·검색 route, 테스트.
- 완료 기준: 세 route가 한 module의 컬럼 목록·변환·페이지 읽기를 쓰고 응답은 그대로다.
- 결과: `TRANSACTION_LOOKUP_SELECT`, `TransactionLookupRow`, `toCalendarTransaction`, `readTransactionLookupRows`를 한 파일에 모았다. 변환 결과는 이전과 같다(테스트가 JSON 출력 일치를 확인). 분석의 서버 로그용 영어 오류 문구만 "Analytics row count…" → "Transaction row count…"로 바뀌었다(사용자 문구는 그대로).
- 남긴 것(일부러 합치지 않음): Excel 다운로드(`export/route.ts`)는 컬럼(`exchange_rate_status` 추가)과 페이지 읽기 방식이 달라 그대로 뒀다. 저장·수정 응답용 `TRANSACTION_RECORD_SELECT`도 컬럼이 더 많아 그대로다.
- 검증: 새 테스트 1개("Task 99").

### Task 100: 메모 검색 `*` 사용 시 결과 누락 수정 (2026-11-16)

- 배경: 개선 3번. `*`가 들어간 검색어는 DB에서 50건으로 자른 뒤 다시 걸러서, 실제 일치 건이 더 있어도 50건보다 적게 나올 수 있었다.
- 범위: `app/api/transactions/search/route.ts`, 테스트.
- 완료 기준: `*` 검색도 실제 일치 건을 최신순으로 최대 50건 돌려준다. `*` 없는 검색은 지금처럼 1회 조회다.
- 결과: `*` 검색은 200행씩 읽으며 실제 일치 50건이 차거나 행이 끝날 때까지 다음 페이지를 읽는다. 상한은 10페이지(2,000행)이고, 상한에 닿으면 찾은 만큼 돌려준다. `*` 없는 검색은 50건 제한 1회 조회 그대로다. 두 경우 모두 마지막 정렬 키로 `id`(내림차순)를 추가해 같은 날짜·시각 거래의 순서를 고정했다(요청 밖 변경, 결과 건수는 같다).
- 검증: 새 테스트 2개("Task 100").
- 미실행: 실제 Supabase 확인 없음. `*` 검색에서 DB 후보가 2,000행을 넘으면 그 뒤의 일치 건은 나오지 않는다(수용한 상한).

### Task 101: 의존성 패치 업데이트 (2026-11-16)

- 배경: 개선 4번. 사용자 승인(2026-11-16 요청)으로 진행. 보안 문제는 아니다.
- 범위: `package.json`, `package-lock.json`만.
- 결과: `next` 16.4.5 → 16.4.6, `eslint-config-next` 16.4.5 → 16.4.6, `@supabase/supabase-js` 2.118.0 → 2.119.0, `lucide-react` 1.14.0 → 1.73.0, `tailwindcss`·`@tailwindcss/postcss` 4.3.0 → 4.3.5, `@types/react` 19.2.14 → 19.3.0, `@types/react-dom` 19.2.3 → 19.3.0, `@types/node` 20.19.40 → 20.19.43, `eslint` 9.39.4 → 9.39.5. `overrides`는 그대로다.
- 올리지 않은 것: `react`·`react-dom` 19.3.1, `typescript` 7, `eslint` 10, `@types/node` 26(메이저·마이너 변경이라 별도 판단 필요).
- 검증: `npm audit --omit=dev` 취약점 0건.

### Task 102: 큰 파일 분리 — 달력·전기 화면, 도메인 테스트 (2026-11-16)

- 배경: 개선 5번. `calendar-view.tsx` 809줄, `electric-view.tsx` 650줄, `scripts/domain-smoke-test.cjs` 약 5,360줄이라 수정할 때마다 읽는 비용이 컸다.
- 범위: 두 화면 파일과 같은 폴더의 새 파일, 테스트 파일. 동작·문구·모양은 바꾸지 않는다(옮기기만).
- 결과(화면): `calendar-view.tsx` 809 → 362줄, `electric-view.tsx` 650 → 338줄. state와 effect는 원래 파일에 그대로 두고, 옮긴 부분은 props로 받는다.
  - 달력: `calendar-bank-notification-list.tsx`(분류 대기), `calendar-month-grid.tsx`(요일·날짜 칸), `calendar-day-detail.tsx`(선택한 날 목록), `use-calendar-day-gestures.ts`(터치·더블탭·길게 누르기), `calendar-format.ts`.
  - 전기: `electric-rate-form.tsx`(단가), `electric-reading-form.tsx`(입력), `electric-month-summary.tsx`(월 요약), `electric-reading-history.tsx`(기록 목록), `electric-meter-format.ts`.
  - 기존 화면 문자열 검사는 옮긴 파일을 함께 읽도록 대상만 바꿨다(검사 내용은 그대로, 지우거나 약하게 한 것 없음). 월 머리글은 Task 67 검사가 들여쓰기에 의존해 `calendar-view.tsx`에 남겼다.
- 결과(테스트): `scripts/domain-smoke-test.cjs`는 5,361 → 26줄의 진입 파일로 남고(`package.json`·`verify-isolated.mjs`는 그대로), 내용은 `scripts/domain-tests/`의 `harness.cjs`(공통 준비·도구, 731줄)와 순서대로 나눈 8개 파일(`01-`~`08-`, 각 800줄 미만)로 옮겼다. 원래 파일이 주제별로 묶여 있지 않아 원래 순서대로 나눴다.
  - 분리 전후 실행 로그가 같다(116개, 같은 이름·순서). 옛 파일의 빈 줄 아닌 4,932줄이 새 파일들에 모두 있다. 추가된 203줄은 파일 연결(`require`, `module.exports`, 파일별 `eslint-disable`)이다.
- 공통 검증(Task 98~102를 모두 합친 메인 폴더에서): `npm run verify:isolated` exit 0, lint 경고 0. 도메인 116개(111 → 116, 새 5개: Task 98 2개·Task 99 1개·Task 100 2개). PWA 문법, build, 인증 설정, Origin 47, intake 15, route 41. `npm audit --omit=dev` 0건.
- 미실행: 실제 브라우저 화면 확인을 하지 않았다(화면 분리는 코드 대조와 기존 자동 검사로만 확인). iPhone Safari·설치형 PWA 실기기 미검증. 운영 DB 확인 없음. 커밋·push는 승인 전.
- 남긴 것: `CLAUDE.md` 6-1의 "`scripts/domain-smoke-test.cjs` 4800줄" 문구가 실제와 달라졌다(갱신 제안). `docs/TASKS.md`의 Task가 19개라 오래된 항목을 보관본으로 옮길 때가 됐다.


### Task 103: 전체 코드 검토 후 효율 리팩토링 (2026-11-16)

- 배경: 사용자 요청("전체 코드를 검토해 더 효율적인 프로그램이 되도록 리팩토링"). 서버·화면 A(달력·입력·PWA)·화면 B(설정·전기·분석)를 읽기 전용 서브에이전트 3개가 검토했고, 그중 응답 형식·금액·화면 모양을 바꾸지 않는 것만 반영했다.
- 범위: `app/api/electric-readings/**`, `app/api/settings/route.ts`, `app/api/transactions/import/preview/route.ts`, `lib/electric/electric-record-store.ts`, `lib/db-excel/import-request.ts`, `lib/calendar/transactions.ts`, `components/calendar/calendar-view.tsx`·`calendar-month-grid.tsx`, `components/forms/use-exchange-calculator.ts`, `components/settings/app-settings-provider.tsx`, 죽은 코드, 테스트.
- 완료 기준: 동작·응답·금액은 그대로이고 `npm run verify:isolated`가 통과한다.
- 결과(서버 — DB 왕복 줄이기):
  - 전기 탭 응답(`respondWithElectricMonth`): 기록 조회와 단가 설정 조회를 동시에 보낸다(순차 2회 → 동시).
  - 전기 저장(POST): 단가 설정 조회와 환율 조회를 동시에 보내고, 응답을 만들 때 이미 읽은 설정을 다시 읽지 않는다(설정 조회 2회 → 1회).
  - 전기 삭제: 조회 후 삭제 2회 왕복 → 삭제하면서 일자를 받는 1회. 전기 수정은 8개 열 대신 `reading_date`만 읽는다. DB 오류 시 삭제 500 문구가 "조회 중"에서 "삭제 중"으로 바뀐다.
  - 설정 PATCH(전기 단가): 환율 조회와 현재 통화 조회를 동시에 보낸다. 단가 형식 검사는 복사본 대신 `isPositiveCurrencyAmount`를 쓴다. 저장할 항목이 없는 요청은 환율을 조회하지 않고 바로 400이다(전에는 환율 조회 실패 시 503이 먼저 날 수 있었다).
  - Excel 미리보기: 파일 해석과 교체 대상 건수 조회를 동시에 진행한다.
  - Excel 업로드에 multipart가 아닌 본문이 오면 500 대신 400("요청 형식을 확인해 주세요.")으로 응답한다(4장 규칙 위반 수정, 요청 밖의 작은 수정).
- 결과(화면 — 다시 계산·다시 그리기 줄이기):
  - 설정 provider: 새로 받은 환율표가 이전과 값이 같으면 이전 객체를 유지한다. 환율에 의존하는 달력·분석 집계가 다시 계산되지 않는다. 통화 목록(약 160개 이름)은 통화 코드 구성이 바뀔 때만 다시 만든다.
  - 달력: 날짜별 합계를 `buildDailyTotals`로 한 번 계산해(useMemo) 격자에 넘긴다. 전에는 렌더마다 42칸이 각자 두 번씩 환산했다. `groupTransactionsByDate`는 배열 복사 대신 push를 쓴다(순서 동일).
  - 계산 탭 hook: 환율을 effect로 state에 복사하던 것을 파생값으로 바꿨다(3장 규칙). 사용자가 넣은 값만 state이고 연결 금액·기본 환율 칸은 `useMemo` 파생값이다. ref 3개·effect 1개가 없어지고 환율 갱신 때 렌더가 1회 준다. 통화가 바뀌면 전처럼 입력을 모두 비운다.
  - 개발 전용 환율표(`local-qa-rate-snapshot`)는 필요할 때만 불러와 운영 번들에서 뺐다(검토 에이전트 실측 약 2KB).
- 결과(죽은 코드 삭제, 사용처 0건 확인): `lib/supabase/client.ts`(브라우저용 Supabase client, 8-3과도 어긋남), `lib/analytics/date.ts`, `getCurrentVndKrwRate`, `sumStoredKrw`, `formatUsdToKrwRate`, `SUPPORTED_CURRENCIES`, `LOCAL_QA_RATE_SNAPSHOT_DATE`, `calculations.ts`의 `isIsoDate` 재수출, `use-monthly-transactions.ts`의 `invalidateMonthlyTransactionsCache` 재수출, `getColorBasisAmount`.
- 테스트: Task 88 검사를 새 동작에 맞게 고쳤다 — "기록 오류 뒤 설정을 읽지 않는다" 단언은 동시 조회와 맞지 않아 지웠고(응답 500·문구 검사는 유지), 삭제 호출 순서를 1회 삭제로 바꿨으며, 없는 기록 삭제 404·이미 읽은 설정 재사용·`buildDailyTotals` 검사를 추가했다. route 테스트에 multipart 아닌 Excel 업로드 400 검사 2개를 추가했다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0. 도메인 116, PWA 문법, build, 인증 설정, Origin 49(47 → 49), intake 15, route 41.
- 미실행: 실제 응답 시간·렌더 시간 측정 없음(효과는 왕복 횟수 기준이고 시간은 추정). 실제 브라우저 화면 확인 없음. iPhone Safari·설치형 PWA 실기기 미검증. 운영 DB 확인 없음. 커밋·push는 승인 전.
- 반영하지 않은 후보(판단 필요):
  - 효율: 비활성 탭 4개 지연 로드(오프라인 PWA 캐시 영향), 환율 로그 저장을 응답 뒤로 미루기(폴백 환율 최신성 영향), 전기 저장 때 저장된 단가 환율이 있으면 환율 조회 생략(503 → 성공으로 상태코드 변화), 아이콘 PNG 정적 생성, Excel 다운로드 페이지 읽기 중복 제거, 입력·수정 시트 틀 공용화.
  - 버그: 1 미만 소수 금액(예: 0.5 USD)을 Excel로 다시 올릴 수 없음(`parsePositiveCurrencyAmountCell`), 통화 선택·설정 탭이 입력이 없는데도 당겨서 새로고침 확인창을 띄울 수 있음(`data-pull-refresh-draft`), 알림 무시·로그인 실패 시 영어 브라우저 오류 문구 노출, 메모 규칙 저장이 2xx 본문을 못 읽으면 실패로 표시, 전기 기록이 없을 때 "이번 달"을 서버 UTC로 정함(매월 1일 00~07시 베트남 시각), 입력 폼이 통화 변경을 effect로 늦게 반영, pwa-provider의 localStorage 접근에 예외 처리 없음.

### Task 104: Task 103 검토에서 찾은 버그 일괄 수정 (2026-11-16)

- 배경: 사용자 요청("인수인계서 확인 후 이전 세션에서 확인한 버그 7개 한꺼번에 수정"). `HANDOVER.md` §4 버그 목록 전체.
- 범위: `lib/db-excel/transactions.ts`, `components/settings/currency-selection-section.tsx`, `components/database/database-view.tsx`·`use-transactions-excel.ts`, `components/calendar/use-bank-notifications.ts`, `app/login/login-form.tsx`, `components/database/bank-memo-rules-section.tsx`, `lib/electric/calculations.ts`, `components/forms/use-spending-form.ts`, `components/pwa/pwa-provider.tsx`, 테스트.
- 완료 기준: 각 버그를 재현하는 테스트가 통과하고 `npm run verify:isolated`가 통과한다. 금액 계산·응답 형식은 그대로.
- 결과:
  1. Excel: 정수부가 0인 소수 금액(0.5 USD, 0.05 USD)을 다시 올릴 수 있다. 0·0.00은 전처럼 거부한다.
  2. 통화 선택: 당겨서 새로고침 확인창은 편집 중일 때만 뜬다(설정이 늦게 도착해 draft와 저장 통화가 잠깐 달라도 뜨지 않음).
  3. 설정 탭: 기간을 "오늘"이 아니라 화면을 연 시점의 기본 기간과 비교한다(`rangeChanged`). 자정을 넘겨도 근거 없는 확인창이 뜨지 않는다.
  4. 알림 무시·로그인: `requestApi`로 바꿔 응답이 없거나 본문이 JSON이 아니어도 한국어 문구를 보인다. 알림 무시 2xx는 본문이 없어도 성공.
  5. 메모 규칙 추가·수정·삭제: `requestApi`로 통일. 2xx인데 본문을 못 읽으면 실패 대신 목록을 다시 읽고, 그것도 못 읽으면 "저장했지만 목록을 새로 읽지 못했습니다"를 보인다.
  6. 전기: 기록이 없을 때 기본 월을 베트남 시각(UTC+7) 기준으로 정한다(`getCurrentMonthValue(now)`). 매월 1일 00~07시에 지난달이 되던 문제.
  7. 입력 폼: 통화가 바뀌면 같은 렌더에서 금액을 비운다(effect 지연 제거). PWA 설치 안내의 localStorage 접근을 try/catch 도우미 3개로 감쌌다.
- 테스트: `08-lookup-hooks-memo.cjs`에 Task 104 검사 6개 추가(Excel 0.5/0.05/0 동작, 확인창 조건, 알림 무시·로그인 오류 문구 동작, 메모 규칙 저장 경로, 베트남 월 경계, 입력 폼·localStorage). `06-memo-rules-settings.cjs`의 옛 문자열 검사 3곳을 새 코드에 맞게 수정. `harness.cjs`의 로그인 모듈 로더가 `api-request`를 불러오도록 추가.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0. 도메인 122(116 → 122), PWA 문법, build, 인증 설정, Origin 49, intake 15, route 41.
- 미실행: 실제 브라우저 화면 확인 없음. iPhone Safari·설치형 PWA 실기기 미검증(사파리 개인정보 보호 모드 localStorage 예외 포함). 운영 DB 확인 없음. 커밋·push는 승인 전.

### Task 105: 새 형식 카드 승인 알림 해석 (2026-11-26)

- 배경: 사용자 제보. 2026-11-26 카드 결제 알림 `Debit정상승인 SAMPLE USER님(**01) tlrks 26-11-2026 15:33 금액 22,000 가게 .op*sample ride 출금가능금액 3,400,000(VND)`이 "해석 불가"로 접수됐다. SOL VN 카드 승인 알림이 `날짜/시각/금액/가맹점,출금가능금액` 형식에서 `금액 …`·`가게 …` 항목 형식으로 바뀌었는데, 해석 규칙은 옛 형식만 받았다. 계좌 출금 알림은 영향 없음.
- 범위: `lib/bank-notification/parse.ts`(카드 승인 새 형식 정규식 추가), `scripts/domain-tests/04-origin-pullrefresh-bank.cjs`. API·DB·화면은 바꾸지 않는다.
- 완료 기준: 제보된 알림이 `card_approval`·금액 22000·메모 `.op*sample ride`으로 해석되고, 옛 형식 테스트가 그대로 통과하며 `npm run verify:isolated`가 통과한다.
- 결과: 옛 형식과 새 형식을 모두 받는다. 새 형식은 금액(`금액`)·가맹점(`가게`) 항목 이름과 `출금가능금액 …(VND)` 끝을 확인하고, 시각 앞의 항목 이름(현재 `tlrks`)은 은행 표기가 바뀔 수 있어 한 단어까지 이름과 상관없이 받는다(없어도 됨). 가맹점 뒤 쉼표는 있어도 없어도 된다. 금액 형식·0·빈 가맹점·USD·항목 이름 누락은 전처럼 해석 불가. 메모·규칙 대상(ruleText)은 가맹점 이름이고 소비일자는 전처럼 수신 시각 기준.
- 테스트: 새 형식 해석 검사 1개 추가(실제 알림, 줄바꿈 분리, `시간` 표기, 시각 항목 이름 없음·가맹점 뒤 쉼표, 해석 불가 5종).
- 검증: `npm run verify:isolated` exit 0, lint 경고 0. 도메인 123(122 → 123), PWA 문법, build, 인증 설정, Origin 49, intake 15, route 41.
- 미실행: 실제 단축어 접수 확인 없음(배포 후 다음 카드 결제 알림으로 확인). 이미 "해석 불가"로 접수된 11-26 알림은 다시 해석하지 않는다(운영 DB 변경 없음, 앱에서 직접 처리). 새 형식의 카드 승인취소 알림 샘플은 없다(앞부분 `Debit승인취소`만 보므로 형식이 바뀌어도 제외될 것으로 예상). 커밋·push는 승인 전.
- 배포(2026-11-26 추가): `42c033f`·`c933b89` push 후 Vercel이 커밋 작성자 메일 문제로 `Deployment was blocked` → 운영 미반영이었다. Task 106의 빈 커밋 `b1fd3d4`로 함께 배포됐다(Task 106 기록 참고).

### Task 106: 계산 탭 계좌 잔고 (2026-11-26)

- 배경: 사용자 요청. 계산 탭 환율 계산 위에 `계좌 잔고: 3,500,000 동`과 [금액수정]·[입금]을 보이고, 달력에 입력한 지출('기타' 제외)만큼 자동 차감한다.
- 범위: migration `20261126000000_account_balance.sql`(`account_balance`·`account_deposits` 테이블, `transactions.excluded_from_balance`, `get_account_balance()`·`set_account_balance()`, `replace_transactions`에 업로드 표시 추가), `app/api/account-balance/route.ts`(GET/PUT/POST), `lib/account-balance/amount.ts`, `components/forms/account-balance-card.tsx`·`use-account-balance.ts`, `exchange-calculator.tsx`(카드 1줄), 테스트, `DECISIONS.md` D-030.
- 완료 기준: 잔고 조회·수정·입금이 되고, 기준 시각 뒤 입력된 '기타'·Excel 업로드가 아닌 거래만 차감되며 `npm run verify:isolated`가 통과한다.
- 결과: 규칙은 D-030. 잔고는 저장하지 않고 SQL 함수에서 합산(1000행 제한 무관). 기준 시각은 DB `now()`. 새 테이블은 RLS on, anon·authenticated 권한 회수. `/api/settings`는 건드리지 않았다. 계산 탭을 열 때마다 잔고를 새로 읽는다(캐시 없음 → 로그아웃 경로 변경 불필요). 미설정이면 "미설정"과 [입금] 비활성. 잔고가 음수가 되면 그대로 음수로 보인다.
- 테스트: 도메인 2개(금액 파싱·표시, migration의 기타·업로드 제외·권한 회수), route 6개(GET 503, 깨진 JSON·음수·0 입금·배열 400, 유효 PUT 503) + 비인증 401.
- 검증: `npm run verify:isolated` exit 0. 도메인 125(123 → 125), PWA 문법, build, 인증 설정, Origin 49, intake 15, route 47(41 → 47).
- 운영 DB: 사용자 승인 후 `db push`로 `20261126000000` 적용(대기 migration은 이것 하나). `supabase-access-smoke-test`에 새 테이블 2개·함수 2개 검사 추가 → 통과(anon 42501 거부, service role 조회 정상, 기준 잔고 0행). `db advisors --linked` 문제 없음.
- 미실행: 실제 차감 동작(SQL 함수)은 자동 테스트로 확인하지 못했다(첫 잔고 입력 후 실사용으로 확인). 실제 브라우저 화면 확인 없음, iPhone 실기기 미검증.
- 배포: 앱 `27286ec`·docs `ceebe29` push 후 CI는 성공했으나 Vercel production이 `Deployment was blocked`. 원인은 Task 105부터 Mac에서 만든 커밋의 작성자 메일이 `ryan@Ryanui-MacBookPro.local`(git 미설정 기본값)이라 Vercel 계정과 연결되지 않은 것. Task 105(`42c033f`·`c933b89`)도 같은 이유로 운영에 반영되지 않았었다. 저장소 `git config user.email`을 GitHub 계정 메일로 설정하고 빈 커밋 `b1fd3d4`를 push → CI 성공, Vercel Production 배포 성공(Task 105·106 함께 반영). 운영 smoke: `/login` 200, 비인증 `/` 307, `/api/transactions` 401, `/api/account-balance` 401, manifest 200, `/sw.js` 200. 배포가 막혀 있던 동안(19:20 Ready 이전) 접수된 새 형식 카드 알림(19:02, Google One 2,777,778 VND)은 옛 규칙으로 "해석 불가"가 됐다. 현재 코드로는 `card_approval`·2777778·`Google One`으로 해석됨을 로컬에서 확인했다.
- 환경: 이 세션부터 macOS(`/Users/ryan/projects/rhojoon`)에서 작업한다. Vercel CLI 67.0.0을 npm 전역으로 설치했다. CLAUDE.md 작업 위치·함정 항목을 갱신했다.

### Task 107: 계좌 잔고 [+]/[−] 칸과 VND 표기 (2026-11-26)

- 배경: 사용자 요청. [금액수정] 창에서 잔고 아래 [+]·[−] 칸으로 더하거나 뺄 수 있게 하고, 한 칸에 입력하면 나머지 두 칸은 입력 불가. 잔고 영역의 "동"을 "VND"로 표기.
- 사용자 결정: 표기만 "VND"로 바꾸고 환산하지 않는다(D-030 단위 규칙 유지). [−]는 DB 변경 없이 서버가 현재 잔고 − 금액을 새 기준 잔고로 저장.
- 범위: `lib/account-balance/amount.ts`(`resolveBalanceEdit`, `subtractAccountBalance`, 표기 VND), `app/api/account-balance/route.ts`(POST `direction: "withdraw"`), `components/forms/account-balance-card.tsx`·`use-account-balance.ts`, 테스트, D-030 문구.
- 완료 기준: 세 칸 중 한 칸만 입력 가능, [+]는 입금, [−]는 차감, 잔고 칸은 새 잔고로 저장. 화면·오류 문구에 "동" 대신 "VND". `npm run verify:isolated` 통과.
- 결과: 잔고 칸은 처음 값에서 바뀌면 "입력함"으로 보고 [+]·[−]를 막는다. 잔고 미설정이면 [+]·[−]는 입력 불가. [−] 결과가 음수면 "현재 잔고보다 큰 금액은 뺄 수 없습니다." 좁은 폭에서 큰 금액이 잘리지 않게 세 칸은 세로로 쌓았다. [입금] 버튼·창은 그대로 두고 단위만 VND.
- 테스트: 도메인 1개(세 칸 입력 가능 규칙, 차감 BigInt·음수 거부, 카드에 "동" 없음) + 기존 표기 기대값 VND로 변경. route 3개(0 출금 400, 알 수 없는 direction 400, 유효 출금 503).
- 검증: `npm run verify:isolated` exit 0. 도메인 125 → 126, route 47 → 50.
- 남은 위험: [−]는 "읽기 → 새 기준 잔고 저장" 두 단계라 그 사이(수십 ms)에 다른 기기에서 입력된 거래는 차감에서 빠질 수 있다(단일 사용자라 수용). 실제 브라우저 화면 확인 없음, iPhone 실기기 미검증.

### Task 108: 계좌 잔고 [수정] 버튼 하나로 정리 (2026-11-26)

- 배경: 사용자 요청. [금액수정]의 [+]와 [입금]이 겹친다. 카드는 `계좌 잔고: 1,475,101 VND [수정]` 한 줄, 팝업은 `계좌 잔고` 칸 아래 `더할 금액`·`뺄 금액` 두 칸을 나란히.
- 범위: `components/forms/account-balance-card.tsx`, 도메인 테스트. API·DB 변경 없음(더할 금액은 기존 입금 POST, 뺄 금액은 Task 107 withdraw).
- 완료 기준: [입금] 버튼·입금 창이 없고, [수정] 팝업에서 세 칸 중 한 칸만 입력해 저장된다. `npm run verify:isolated` 통과.
- 결과: 카드는 잔고 문구와 [수정] 버튼 한 줄(잔고가 길면 문구만 줄바꿈). 팝업 제목이 `계좌 잔고` 칸의 이름을 겸한다. 더할·뺄 금액은 2열로 두고 좁은 폭에 맞춰 글자(text-base)·여백을 줄였다. 잔고 미설정이면 두 칸은 입력 불가(이전 [입금] 비활성과 같은 규칙).
- 테스트: 도메인 Task 107 항목에 [입금]·"금액수정" 없음, [수정]·두 칸 2열 배치 검사 추가.
- 검증: `npm run verify:isolated` exit 0. 도메인 126, route 50.
- 남은 위험: 390px 폭에서 두 칸 입력 영역은 약 100px라 9자리(100,000,000) 이상은 칸 안에서 가로로 밀려 보일 수 있다(입력·저장에는 문제 없음). 실제 브라우저 화면 확인 없음, iPhone 실기기 미검증.
