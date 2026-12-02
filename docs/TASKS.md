# 작업 목록

이 문서는 운영 중인 앱의 현재 작업 단위를 관리한다. 한 번에 하나의 task만 구현하고 완료 기준을 검증한 뒤 다음 task로 이동한다.

- Task 1~102는 `docs/TASKS_ARCHIVE.md`로 옮겼다. 필요한 Task만 `grep -n '^### Task' docs/TASKS_ARCHIVE.md`로 찾아 범위를 읽는다.
- 이 파일에는 최근 Task를 대략 10개만 둔다. 넘으면 오래된 것부터 보관본 끝으로 옮긴다.

## Source에서 개발·운영 관리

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

### Task 109: 중복 코드 제거·가독성 리팩토링 (2026-11-27)

- 배경: 사용자 요청. 중복 코드를 줄이고 읽기 쉽게 정리한다. 동작·화면·문구·금액 계산은 바꾸지 않는다.
- 범위: API 라우트 공통 헬퍼(400 문구·no-store·Supabase 미설정·id 검사), 스크립트 공통 헬퍼(env 읽기·smoke 서버·transpile 로더), 날짜 헬퍼·불필요한 export 정리, 거래 페이지 조회 루프 통합, UI 공통 틀(하단 시트·가운데 팝업·월 이동·저장완료 팝업 문구), 클라이언트 응답 처리. 소스 문자열 테스트는 같은 의도로 고친다.
- 제외: 금액·환율 계산 함수(`roundDivide`, 소수 파싱·포맷, USD 입력 정리), gateway 응답 분기, 시간대가 다른 월 범위 함수. 의존성·DB·환경변수 변경 없음.
- 완료 기준: `npm run verify:isolated` 통과, 도메인·route 테스트 수가 줄지 않는다, 순감소 줄 수 기록.
- 결과 (단계마다 사용한 모델):
  - API (Sonnet): `lib/api/errors.ts`에 `invalidRequestFormat`, `jsonNoStore`, `invalidIdResponse`를 만들고 16개 route에 적용했다. `requireSupabase` 래퍼도 만들어 봤지만 원래 2줄보다 길어져 되돌렸다.
  - 스크립트 (Haiku): 같은 코드가 두 벌 있던 env 읽기 함수를 `scripts/lib/local-env.mjs`로, smoke 서버 헬퍼(`appendLog`·`waitForServer`·`stopServer`·`formatFailure`)를 `scripts/lib/smoke-server.mjs`로 옮겼다.
  - 날짜·export (Sonnet): 화면마다 따로 있던 `today`·`firstDayOfMonth`·`formatDateValue`를 `lib/calendar/date.ts`의 함수로 바꿨다. 기기 시간 기준이 같은지 먼저 확인했다. 전기의 `isMonthValue`는 달력 쪽 함수를 다시 내보낸다. 단순히 다른 함수를 부르기만 하던 `sumCurrencyAmounts`를 지웠다. 같은 파일 안에서만 쓰는 상수 17개의 export를 뗐다. 테스트의 transpile 후 실행 코드 15곳은 `runTranspiledInContext`로 모았다.
  - 페이지 조회 (Opus): Excel 다운로드와 달력·분석이 `readAllTransactionPages` 하나로 읽는다. 건수·빠진 페이지·중복 id 검사는 그대로이고 `supabase!` 단언을 없앴다.
  - UI (Opus): `BottomSheet`(빠른 입력·수정·메모 규칙 시트), `ModalCard`(가운데 팝업 4개), `MonthNav`(달력·분석 월 이동), `saveCompletePopupProps`(저장완료 팝업 3화면), `okPayloadOrThrow`(조회 hook 3개), 메모 규칙 `fetchRules` 하나로 정리했다.
  - 문서: TASKS.md에 Task가 26개라 Task 84~99를 보관본으로 옮겼다.
- 화면 차이: 빠른 입력 시트 닫기 버튼에 `shrink-0`이 붙었다(다른 두 시트와 같아짐, 화면 변화 없음). 대화상자 속성 순서만 바뀌었다. 문구·class·aria는 같다.
- 동작 차이: Excel 다운로드가 실패할 때 서버 로그에 남는 영어 오류 문구 2개가 공통 문구로 바뀌었다("completeness could not be verified" → "row count could not be verified"). 사용자에게 보이는 문구는 같다.
- 테스트: 소스 문자열 검사가 깨진 곳은 같은 의도로 고쳤다(06 월 입력·시트·Customize, 07 저장완료 팝업·ConfirmDialog, 08 검색 날짜 비교). 공통 컴포넌트의 class·aria 검사와 `saveCompletePopupProps` 실행 검사를 추가했다.
- 검증: 단계마다 `npm run verify:isolated` exit 0, `tsc --noEmit` 통과. 도메인 126, origin 49, intake 15, route 50(모두 이전과 같음). `/code-review high`에서 동작 버그는 없었다.
- 줄 수: 수정 파일 +727/−1016, 새 파일 5개 +273 → 전체 약 16줄 감소. 앱 코드(app·components·lib)는 중복을 공통 파일로 옮긴 것이라 거의 같고, scripts는 테스트 검사를 늘리고도 28줄 줄었다.
- 실행하지 못한 항목: 실제 브라우저 화면 확인, iPhone Safari·설치형 PWA 실기기 검증 없음. 의존성·DB를 바꾸지 않아 `npm audit`·supabase smoke는 생략했다.

### Task 110: 안 쓰는 코드 삭제·메모 규칙 저장 처리 중복 정리 (2026-11-29)

- 배경: 사용자 요청("프로젝트를 진단하고 불필요한 코드를 정리"). 읽기 전용 진단에서 앱이 전혀 쓰지 않는 코드와 메모 규칙 저장 처리의 작은 중복이 남아 있었다. 사용자가 "죽은 코드 + 메모 규칙 중복" 범위를 골랐다.
- 범위: `lib/fx/api-provider.ts`(삭제), `lib/fx/exchange-rate.ts`, `lib/fx/money.ts`, `lib/bank-notification/memo-rules.ts`, `types/electric.ts`, `components/database/bank-memo-rules-section.tsx`, 도메인 테스트.
- 제외: 금액 계산 함수 자체(`convertVndToKrw` 등은 그대로), `roundDivide` 3벌, gateway 응답 분기, 효율 후보 a~f. 의존성·DB·환경변수 변경 없음. 화면·문구·API 응답 변경 없음.
- 완료 기준: 삭제한 이름이 앱·테스트에서 참조되지 않고(재도입 방지용 부정 검사 제외), `npm run verify:isolated`가 통과한다. 도메인 테스트는 삭제된 파일 전용 1개만 줄어든다(126 → 125). 순감소 줄 수 기록.
- 결과(삭제, 앱 어디서도 쓰지 않음을 import·이름 검색으로 확인):
  - `lib/fx/api-provider.ts`(51줄): Task 84에서 `lib/client/rate-keeper.ts`로 바뀐 뒤 import하는 곳이 없었다(원래 번들에도 안 들어가 앱 크기·속도 변화 없음). 이 파일만 쓰던 `ExchangeRateProvider` 인터페이스도 지웠다.
  - `lib/fx/money.ts`의 `calculateLinkedExchangeAmounts`와 타입 2개: 옛 VND 전용 연결 금액 계산. 계산 탭은 다중 통화용 `calculateAmounts`(`use-exchange-calculator.ts`)를 쓴다. 이 함수가 부르던 환산 함수들은 다른 곳에서 쓰므로 그대로 뒀다.
  - `lib/bank-notification/memo-rules.ts`의 `applyMemoRules`: 알림 접수 route는 `findMemoRule`을 직접 쓴다.
  - `types/electric.ts`의 `SaveElectricityRateRequest`·`ElectricCurrency`: 사용처 0.
- 결과(메모 규칙): 추가·수정 저장의 같은 마무리("응답의 규칙으로 목록 고침, 없으면 목록 다시 읽기 → 저장 완료 팝업 또는 '목록을 새로 읽지 못했습니다'")를 `applySavedRule`(모듈 함수)과 `showSaveResult`(시트 안 함수)로 한 곳에 모았다. 호출 순서(목록 반영 → 입력 정리 → 팝업)와 404·실패·응답 없음 분기·문구는 그대로다.
- 테스트(같은 의도로 고쳐 씀):
  - 01: `calculateLinkedExchangeAmounts` 단언을 같은 기대값의 환산 함수 직접 호출로 바꿨다(0.4 USD, 2,587,321 VND). 삭제된 함수에만 있던 "USD 환율 없음 → 빈 값" 단언은 함께 빠졌다.
  - 06: `applyMemoRules` 단언을 `findMemoRule`로. 규칙 없음은 `null`이고, "원래 가맹점 문구 유지"는 기존 intake 테스트가 계속 검사한다. 저장 완료 팝업 검사는 "`setShowSavedPopup(true)`는 `showSaveResult` 안 1곳, 추가·수정이 모두 `showSaveResult`를 부름"으로 바꿨다.
  - 08: "본문 없는 2xx면 목록을 다시 읽는다" 검사를 `applySavedRule`의 순서(`readSavedRule` → 없으면 `reloadRules`)와 호출 2곳, `showSaveResult`의 두 분기로 바꿨다.
  - 03: "exchange provider…" 테스트 1개 삭제(삭제한 파일 전용). 같은 의도(진행 중 조회 합치기·실패 뒤 회복)는 rate-keeper 테스트(Task 84)가 검사한다. 07의 `apiExchangeRateProvider` 부정 검사는 재도입 방지용으로 남겼다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0. 도메인 125(126 → 125, 위 삭제 1개), PWA 문법, build, 인증 설정, Origin 49, intake 15, route 50. `npx tsc --noEmit --incremental false` 통과. 삭제한 이름 검색 결과는 07 부정 검사 1곳만.
- 줄 수: 앱(app·components·lib·types) +38/−136(순 −98). 이 중 `bank-memo-rules-section.tsx`는 +38/−28(순 +10)이다. 함수 머리·주석 때문에 줄은 늘었지만 같은 처리가 두 곳에서 한 곳이 됐다. 테스트 +18/−51(순 −33).
- 실행하지 못한 항목: 실제 브라우저 화면 확인, iPhone Safari·설치형 PWA 실기기 검증 없음(메모 규칙 추가·수정 후 저장 완료 팝업 포함). 의존성·DB를 바꾸지 않아 `npm audit`·supabase smoke는 생략했다. 커밋·push는 승인 전.
- 다음 후보(진단에서 찾음, 이번 범위 밖): 문서 불일치 4곳(D-030 문구, CLAUDE.md 10·92·157행) → Task 111. 소스 문자열 검사 약 300개(06·07 파일에 몰림)를 동작 검사로 조금씩 바꾸기. 의존성 patch 업데이트(`@supabase/supabase-js` 2.119.2, `lucide-react` 1.84.0, `@types/react` 19.3.3, 별도 승인 필요).

### Task 111: 문서·규칙 문구를 현재 코드에 맞추기 (2026-11-29)

- 배경: Task 110 진단에서 찾은 문서 불일치 4곳. 사용자 요청("1번: 문서 수정 해 줘"). 문서만 고치고 앱 동작은 바꾸지 않는다.
- 범위: `CLAUDE.md`, `docs/DECISIONS.md`(D-030), `docs/TASKS.md`, `docs/TASKS_ARCHIVE.md`.
- 완료 기준: D-030 문구가 현재 화면 이름과 같고 규칙 내용은 그대로. `CLAUDE.md`의 보관본 범위·큰 파일 예시·`GLOSSARY.md` 상태가 실제와 같다.
- 결과:
  - D-030: [금액수정]·[입금]·[+]/[−] 표현을 현재 UI(카드 `계좌 잔고: … VND [수정]`, 팝업 `계좌 잔고`·`더할 금액`·`뺄 금액`)로 바꾸고 변경 이력을 남겼다. 계산·차감 규칙(입력 시각 기준, 기타·업로드 제외, VND, 뺄 금액 방식)은 그대로다. 화면 이름은 `components/forms/account-balance-card.tsx`에서 확인했다.
  - `CLAUDE.md` 10행: 보관본 범위를 고정 숫자 대신 "그 파일 첫 줄 제목 참고"로 바꿨다(Task를 옮길 때마다 숫자가 어긋나지 않게).
  - `CLAUDE.md` 92행: 큰 파일 예시를 `scripts/domain-tests/*.cjs`(500~850줄), `scripts/route-smoke-test.mjs`(690줄), `lib/db-excel/transactions.ts`(557줄)로 바꿨다. `domain-smoke-test.cjs`는 26줄 진입점이다.
  - `CLAUDE.md` 157행: `GLOSSARY.md`는 있고 `docs/adr/`만 없다고 고쳤다.
  - Task 101·102를 `docs/TASKS_ARCHIVE.md` 끝으로 옮겼다(보관본 제목 "Task 1~102").
- 함께 기록(사용자 보고, 2026-11-29):
  - 11-26 해석 불가 카드 알림 2건(`.op*sample ride` 22,000 VND, `Google One` 2,777,778 VND): 사용자가 직접 입력해 처리했다. 운영 DB 일회성 재해석은 하지 않는다.
  - Task 109·110 화면(시트·팝업·메모 규칙 저장 완료 팝업·Excel 다운로드·계좌 잔고 [수정] 등): 사용자 실사용 QA 통과.
- 검증: `grep -n 'TASKS_ARCHIVE\|4800' CLAUDE.md`(4800 없음), D-030 해당 행 확인, `find docs -maxdepth 1 -type f | sort`. 앱 코드 변경 없음.
- 실행하지 못한 항목: 없음. 커밋·push는 `/commit` 입력 전.

### Task 112: 의존성 범위 안 업데이트 (2026-11-29)

- 배경: 사용자 승인("4번: 승인할게. 진행 해 줘.", 2026-11-29). 보안 문제는 아니다.
- 범위: `package.json`, `package-lock.json`만.
- 완료 기준: 현재 범위 안(wanted) 버전으로 올리고 `npm audit --omit=dev` 0건, `npm run verify:isolated` 통과.
- 결과: `@supabase/supabase-js` 2.119.0 → 2.119.2(patch), `lucide-react` 1.73.0 → 1.84.0(minor), `@types/react` 19.3.0 → 19.3.3(patch, `package.json` 범위 `^19`는 그대로).
- 올리지 않은 것: `react`·`react-dom` 19.3.1, `typescript` 7, `eslint` 10, `@types/node` 26(범위 밖, 별도 판단 필요).
- 검증: `npm audit --omit=dev` 취약점 0건. `npm run verify:isolated` exit 0: 도메인 125, 인증 설정 통과, origin 49, intake 15, route 50. 로그 `.scratch/verify-task111-112.log`.
- 실행하지 못한 항목: 실제 화면 확인 없음(아이콘 모양 변화 가능성은 `lucide-react` minor 업데이트라 낮다고 추정). 커밋·push는 `/commit` 입력 전.

### Task 113: 소비 입력·수정 메모 자동완성 (2026-12-01)

- 배경: 소비 입력·수정 시트의 메모 입력칸에서 기존 거래 메모를 입력할 때 추천 문구(예: `'편'` → `'편의점'`, `'편의점-세븐일레븐'`, `'편의점-페밀리마트'`)를 선택해 저장할 수 있게 한다.
- 범위: `lib/transactions/memo-autocomplete.ts`, `app/api/transactions/memo-suggestions/route.ts`, `lib/client/persistent-cache.ts`, `lib/client/transaction-cache.ts`, `lib/client/transaction-save-gateway.ts`, `components/transactions/use-memo-suggestions.ts`, `components/ui/use-modal-dialog-focus.ts`, `components/ui/memo-field.tsx`, `components/calendar/calendar-quick-add-sheet.tsx`, `components/transactions/transaction-edit-sheet.tsx`, `scripts/domain-tests/04-origin-pullrefresh-bank.cjs`, `scripts/domain-tests/08-lookup-hooks-memo.cjs`, `scripts/domain-tests/harness.cjs`, `scripts/route-smoke-test.mjs`.
- 완료 기준: 기존 거래 메모 전체(1,000행 초과 페이지네이션 포함)를 집계해 클라이언트에서 즉시 필터링·추천한다(1글자 이상 입력 시 표시, 앞부분 일치·한글 자모 조합 일치·포함 일치 순, 빈도→최근일→가나다순 최대 6개). 추천 선택 시 메모칸에 채워지고 Enter 저장(D-004)·Escape 닫기·로그아웃 캐시 삭제가 유지되며 `npm run verify:isolated`를 통과한다.
- 결과:
  - `lib/transactions/memo-autocomplete.ts`: 공백 제거·대소문자 병합 집계(`aggregateMemoSuggestions`), 한글 자모 분해(`decomposeHangulJamo`)로 조합 중(`ㅍ`·`편ㅇ`·`편으`·`편의`·`편의점-ㅅ`) 깜빡임 없이 추천하는 필터(`filterMemoSuggestions`), 낙관적 추가(`recordMemoSuggestion`), 하이라이트 구간 계산(`findMemoHighlightRange`) 구현.
  - `app/api/transactions/memo-suggestions/route.ts`: `readAllTransactionPages`로 `id, memo, spent_date` 전체를 페이지네이션 조회해 고유 메모 요약을 `Cache-Control: no-store`로 응답(DB migration 없음).
  - 캐시 연동: `persistent-cache.ts` `MAX_ENTRIES` 4→5, `transaction-cache.ts`·`transaction-save-gateway.ts`에서 새 거래 저장 시 추천 캐시에 즉시 반영하고 메모 수정·삭제·Excel 반영·오프라인 동기화·401·로그아웃 시 무효화·삭제되도록 연결.
  - `use-memo-suggestions.ts` & `memo-field.tsx`: 시트 오픈 시 5분 TTL 메모리+localStorage 캐시 우선 조회(오프라인·오류 시 무음 폴백), 인플로우 `role="listbox"` UI, 터치·블러 경쟁 방지, `ArrowDown/Up`+`Enter` 선택 및 하이라이트 없는 `Enter` 저장(D-004) 유지, `Escape`로 목록만 닫기(`use-modal-dialog-focus.ts`의 `defaultPrevented` 가드 포함).
  - 소비 입력(`calendar-quick-add-sheet.tsx`)과 소비 수정(`transaction-edit-sheet.tsx`)에 연결.
- 검증: `npx tsc --noEmit --incremental false` 통과. `npm run verify:isolated` exit 0 (lint 0 경고, 도메인 테스트 129건 통과 [Task 113 신규 4건 포함], PWA 문법 검사, 프로덕션 빌드, 인증 설정 검사, Origin 49, 단축어 intake 15, 메모 추천 미인증 401·인증 200 `no-store` 확인, route 50).
- 실행하지 못한 항목: iPhone Safari 가상 키보드·설치형 PWA 터치 스크롤 실기기 검증 없음. 의존성·DB 변경 없음(`npm audit`, `supabase-access-smoke-test` 생략). 커밋·push는 사용자 승인 전.

### Task 114: 메모 자동완성 선택 시 카테고리 자동 지정 (2026-12-02)

- 배경: 소비 입력·수정 시트에서 메모 추천 항목(예: `'살라'` → `'살라 주차'`)을 선택해 자동완성할 때, 해당 메모의 대표 카테고리(예: `'생활'`)도 함께 자동으로 지정한다.
- 범위: `lib/transactions/memo-autocomplete.ts`, `app/api/transactions/memo-suggestions/route.ts`, `lib/client/transaction-cache.ts`, `lib/client/transaction-save-gateway.ts`, `components/transactions/use-memo-suggestions.ts`, `components/ui/memo-field.tsx`, `components/calendar/calendar-quick-add-sheet.tsx`, `components/transactions/transaction-edit-sheet.tsx`, `scripts/domain-tests/04-origin-pullrefresh-bank.cjs`, `scripts/domain-tests/08-lookup-hooks-memo.cjs`, `scripts/domain-tests/harness.cjs`.
- 완료 기준:
  - 메모 추천 API·집계 함수가 각 고유 메모의 대표 카테고리(가장 많이 사용한 카테고리, 횟수가 같으면 가장 최근 `spent_date`)를 함께 반환한다.
  - 추천 목록 UI는 기존처럼 메모만 표시하고, 소비 입력·수정 시트 모두에서 추천 항목 선택(클릭 또는 `Arrow`+`Enter`) 시 해당 메모의 대표 카테고리가 자동 지정된다.
  - 새 거래 저장 시 같은 카테고리/새 메모는 캐시에 즉시 반영하고, 다른 카테고리 저장·메모가 있는 거래의 카테고리 수정 시 추천 캐시를 무효화하며, 구버전(카테고리 없는) 캐시는 재조회한다.
  - `npm run verify:isolated` 통과.
- 결과:
  - `lib/transactions/memo-autocomplete.ts`: `MemoSuggestion`에 `category?: SpendingCategory`와 `isSpendingCategory` 검증을 추가하고, `aggregateMemoSuggestions`가 메모별 카테고리 빈도·최근 사용일을 집계해 대표 카테고리(최빈도 우선, 동률이면 최근 `spent_date`)를 선정하도록 확장. `recordMemoSuggestion`도 새 메모 저장 시 카테고리를 함께 기록.
  - `app/api/transactions/memo-suggestions/route.ts`: `id, memo, spent_date, category`를 전체 페이지네이션으로 읽어 대표 카테고리 포함 추천 목록 반환(DB migration 없음).
  - 캐시·저장 연동: `lib/client/transaction-cache.ts`에서 새 메모 또는 기존 대표 카테고리와 같은 카테고리 저장은 즉시 반영하고, 기존 대표 카테고리와 다른 카테고리로 저장되면 최빈도·동률 순위 정확성을 위해 캐시를 무효화. `lib/client/transaction-save-gateway.ts`는 새 저장 시 카테고리를 전달하고, 메모가 있는 거래의 카테고리가 수정되면 추천 캐시를 무효화. `components/transactions/use-memo-suggestions.ts`는 카테고리 정보가 없는 구버전 캐시를 감지하면 서버에서 재조회.
  - UI 연동: `components/ui/memo-field.tsx`는 추천 목록에 기존처럼 메모만 표시하되, 클릭 또는 `Arrow`+`Enter` 선택 시 `onSelectSuggestion(suggestion)`을 호출하도록 확장. `components/calendar/calendar-quick-add-sheet.tsx`와 `components/transactions/transaction-edit-sheet.tsx` 모두 선택된 추천의 대표 카테고리를 자동 지정하도록 연결.
- 검증: `npx tsc --noEmit --incremental false` 통과(exit 0). `npm run verify:isolated` 통과(exit 0: lint 0 경고, 도메인 테스트 133건 [Task 114 신규 4건 포함], PWA 문법 검사, 프로덕션 빌드, 인증 설정 검사, Origin 49, 단축어 intake 15, route 50). 로그 `.scratch/verify-task114.log`.
- 실행하지 못한 항목: iPhone Safari·설치형 PWA 실기기 검증 없음. 의존성·DB 변경 없음(`npm audit`, `supabase-access-smoke-test` 생략). 커밋·push는 사용자 승인 전.
