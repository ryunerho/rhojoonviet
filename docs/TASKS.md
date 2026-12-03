# 작업 목록

이 문서는 운영 중인 앱의 현재 작업 단위를 관리한다. 한 번에 하나의 task만 구현하고 완료 기준을 검증한 뒤 다음 task로 이동한다.

- Task 1~109는 `docs/TASKS_ARCHIVE.md`로 옮겼다. 필요한 Task만 `grep -n '^### Task' docs/TASKS_ARCHIVE.md`로 찾아 범위를 읽는다.
- 이 파일에는 최근 Task를 대략 10개만 둔다. 넘으면 오래된 것부터 보관본 끝으로 옮긴다.

## Source에서 개발·운영 관리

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
- 실기기 QA(2026-12-02 사용자 확인): 통과.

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
- 실기기 QA(2026-12-02 사용자 확인): 통과.

### Task 115: CI `Audit production dependencies` 실패 복구 — `minimatch` 취약점 업데이트 (2026-12-02)

- 배경: CI `Quality` run `46786783814`의 `npm audit --omit=dev` 단계가 `minimatch 7.4.0 - 11.0.7` high 취약점 3건(`GHSA-cf2h-pxjq-68xw`, `GHSA-c859-jr93-m5j4`, `GHSA-hqmv-qgp3-jx75`)으로 실패했다. `package.json`의 `overrides.minimatch`가 `11.0.3`으로 고정되어 있어 패치 버전이 반영되지 않았다.
- 범위: `package.json`, `package-lock.json`, `docs/TASKS.md`, `docs/TASKS_ARCHIVE.md`(Task 103~105 보관본 이동).
- 완료 기준:
  - `overrides.minimatch`를 `11.0.10`으로 올리고 `package-lock.json`을 갱신한다.
  - `npm audit --omit=dev` 취약점 0건, `npm run verify:isolated` 통과.
  - `docs/TASKS.md` 항목 수를 10개(Task 106~115)로 정리한다.
- 결과:
  - `package.json`: `overrides.minimatch`를 `"11.0.3"` → `"11.0.10"`으로 상향.
  - `package-lock.json`: `node_modules/minimatch`를 `11.0.10`으로 갱신(직접 의존성 버전 변경 없음).
  - `docs/TASKS.md`·`docs/TASKS_ARCHIVE.md`: Task 103~105를 보관본으로 옮기고 보관본 제목 범위를 `Task 1~105`로 갱신해 `docs/TASKS.md`를 10개 항목(Task 106~115)으로 정리.
- 검증:
  - `npm audit --omit=dev`: `found 0 vulnerabilities` (exit 0).
  - `npm run verify:isolated`: 통과 (exit 0: lint 0 경고, 도메인 133, PWA 문법, 프로덕션 빌드 26/26, 인증 설정, Origin 49, intake 15, route 50). 로그 `.scratch/verify-task115.log`.
  - 문서 구조 확인: `find docs -maxdepth 1 -type f | sort`.
- 실행하지 못한 항목: devDependencies 전체 기준 `npm audit`에 `cross-spawn 7.0.0 - 7.0.6`(critical, `GHSA-ghv9-86vm-4v8m`, Windows 배치 실행 관련) 1건이 남아 있으나 운영 의존성(`--omit=dev`)과 무관하고 이번 승인 범위 밖이라 건드리지 않았다. DB 변경 없음(`supabase-access-smoke-test` 생략). 커밋·push·CI 재확인·Vercel 배포는 사용자 승인 전.


### Task 116: 개발 의존성 `cross-spawn` 취약점 업데이트 (2026-12-02)

- 배경: Task 115 진행 중 확인된 devDependencies 취약점 1건(`cross-spawn 7.0.0 - 7.0.6`, critical, `GHSA-ghv9-86vm-4v8m`)을 사용자 요청·승인으로 즉시 해결한다. 함께 Task 113·114 실기기 테스트 통과 결과를 기록한다.
- 범위: `package-lock.json`, `docs/TASKS.md`. (`package.json` 변경 없음)
- 완료 기준:
  - `npm audit fix`로 `cross-spawn`을 취약 범위 밖(`7.1.2`)으로 갱신한다.
  - `npm audit` 및 `npm audit --omit=dev` 모두 0건, `npm run verify:isolated` 통과.
- 결과:
  - `package-lock.json`: `node_modules/cross-spawn` `7.0.6` → `7.1.2` (`dev: true`, `package.json` 변경 없음).
  - `docs/TASKS.md`: Task 113·114 항목에 2026-12-02 사용자 실기기 QA 통과 기록 추가.
- 검증:
  - `npm audit --omit=dev`: `found 0 vulnerabilities` (exit 0).
  - `npm audit`: `found 0 vulnerabilities` (exit 0).
  - `npm run verify:isolated`: 통과 (exit 0: lint 0 경고, 도메인 133, PWA 문법, 프로덕션 빌드 26/26, 인증 설정, Origin 49, intake 15, route 50). 로그 `.scratch/verify-task116.log`.
- 실행하지 못한 항목: DB 변경 없음(`supabase-access-smoke-test` 생략). 커밋·push·CI·Vercel 배포 확인은 사용자 승인 전.

### Task 117: 시맨틱 디자인 토큰·명암비·시스템 외관·공통 컨트롤 기반 구축 (2026-12-02)

- 배경: Apple HIG UI/UX 개선 티켓 01(`.scratch/apple-hig-ui-polish/issues/01-design-tokens-contrast-and-shared-controls.md`). 라이트·OS 다크·고대비·투명도 줄이기 시맨틱 토큰과 전역 키보드 포커스 링을 도입하고, 주요 강조색 및 공통 UI 컨트롤을 WCAG 2.1 4.5:1 명암비와 접근성 계약에 맞게 정비한다.
- 범위: `app/globals.css`, `app/layout.tsx`, `components/ui/action-button.tsx`, `components/ui/currency-toggle.tsx`, `components/ui/status-message.tsx`, `components/ui/month-nav.tsx`, `components/tabs/bottom-tab-nav.tsx`, `components/ui/modal-card.tsx`, `components/ui/confirm-dialog.tsx`, `components/ui/notice-dialog.tsx`, `app/login/login-form.tsx`, `components/layout/error-screen.tsx`, `components/layout/app-shell.tsx`, `components/calendar/calendar-view.tsx`·`components/analytics/analytics-view.tsx`(상단 헤더 보조 문구 대비), `scripts/domain-tests/09-design-tokens-shared-controls.cjs`, `scripts/domain-smoke-test.cjs`, `docs/TASKS.md`, `docs/TASKS_ARCHIVE.md`.
- 완료 기준:
  - 라이트·OS 다크(`prefers-color-scheme: dark`)·고대비(`prefers-contrast: more`)·투명도 줄이기(`prefers-reduced-transparency: reduce`) 시맨틱 토큰 및 전역 `:focus-visible` 링 정의(앱 내 수동 테마 스위치 없음).
  - 주요 버튼, 헤더 보조 문구, 통화 토글, 모달·로그인·오류 화면의 전경/배경 조합이 라이트·다크·고대비 모드 모두 WCAG 2.1 명암비 4.5:1 이상.
  - `CurrencyToggle` `aria-pressed`, `StatusMessage` `tone="error"` 기본 `role="alert"`, `MonthNav` 입력 14px+ 유지, `BottomTabNav` 5개 탭(D-027) 유지 + 활성 아이콘 채움 구분 + 투명도 줄이기 불투명 배경 폴백.
  - 도메인 테스트 스위트에 토큰 명암비 수학 검증 및 공통 컨트롤 ARIA/시맨틱 토큰 계약을 추가하고 `npm run verify:isolated` 통과.
- 결과:
  - 디자인 토큰·시스템 외관·포커스 링(`app/globals.css`, `app/layout.tsx`): 라이트(`:root`), OS 다크(`prefers-color-scheme: dark`, 기본 `--app-background` vs 상승 `--surface-elevated` 계층 구분), 고대비(`prefers-contrast: more`, 라이트/다크 모두), 투명도 줄이기(`prefers-reduced-transparency: reduce`, `.app-tabbar-surface` 블러 해제 및 불투명 배경) 시맨틱 토큰과 전역 `@layer base` `:focus-visible` 링을 정의. 주요 강조색을 `#0f7e5f`(hover `#0c684e`, 라이트/다크 전경-배경 쌍 전부 4.5:1 이상)로 조정하고 `viewport.themeColor`를 라이트/다크 미디어 배열로 갱신(앱 내 수동 테마 스위치 없음).
  - 공통 컨트롤(`components/ui/currency-toggle.tsx`, `components/ui/status-message.tsx`, `components/ui/month-nav.tsx`, `components/tabs/bottom-tab-nav.tsx`, `components/tabs/tab-icons.tsx`, `components/tabs/tab-config.ts`): `CurrencyToggle` `aria-pressed` 및 고대비 기본 스타일 추가, `StatusMessage` `tone="error"` 기본 `role="alert"` 자동 지정 및 시맨틱 상태 토큰 전환, `MonthNav` 월 입력을 14px(`text-sm`) 및 고대비 포커스 링으로 통일, `BottomTabNav` 5개 탭(D-027) 유지 + 활성 탭 아이콘 채움(`fill="currentColor"` + 분석 막대 전용 `AnalyticsTabIcon`) + `.app-tabbar-surface` 적용.
  - 버튼·모달·로그인·오류 화면·헤더(`components/ui/action-button.tsx`, `components/ui/modal-card.tsx`, `components/ui/confirm-dialog.tsx`, `components/ui/notice-dialog.tsx`, `app/login/login-form.tsx`, `components/layout/error-screen.tsx`, `components/layout/app-shell.tsx`, `components/calendar/calendar-view.tsx`, `components/analytics/analytics-view.tsx`): 하드코딩 라이트 색(`bg-white`, `text-slate-*`, `text-white/75·80` 등)을 시맨틱 토큰으로 교체.
  - 테스트(`scripts/domain-tests/09-design-tokens-shared-controls.cjs`, `scripts/domain-tests/harness.cjs`, `scripts/domain-tests/07-screens-electric-analytics.cjs`): `.tsx` 트랜스파일 로딩을 추가하고 라이트·다크·고대비 4모드 WCAG 2.1 명암비(>= 4.5:1) 수학 검증, 공통 컨트롤 JSX 렌더 ARIA/크기/아이콘 계약, 시맨틱 토큰·수동 테마 스위치 부재 검증 3건을 TDD(Red → Green)로 추가. 구 `07-screens-electric-analytics.cjs`의 하드코딩 클래스 문자열 단언 5곳을 시맨틱 토큰에 맞게 갱신.
  - 문서 정리: `Task 106~107`을 `docs/TASKS_ARCHIVE.md`로 이동(보관본 `Task 1~107`, `docs/TASKS.md` 10개 항목 유지).
- 검증:
  - `npx tsc --noEmit --incremental false`: 통과 (exit 0).
  - `npm run verify:isolated`: 통과 (exit 0: lint 0 경고, 도메인 136건 [신규 3건 포함], PWA 문법, 프로덕션 빌드, 인증 설정, Origin 49, 단축어 intake 15, route 50).
- 실행하지 못한 항목: iPhone Safari·설치형 PWA·VoiceOver·실제 OS 다크/고대비/투명도 줄이기 실기기 검증 없음. 의존성·DB 변경 없음(`npm audit`, `supabase-access-smoke-test` 생략). 커밋·push·CI·Vercel 배포는 사용자 승인 전.

### Task 118: 바텀 시트 스와이프 닫기 및 소비 입력·수정 시트 일관화 (2026-12-02)

- 배경: Apple HIG UI/UX 개선 티켓 02(`.scratch/apple-hig-ui-polish/issues/02-bottom-sheet-gestures-and-form-consistency.md`). 모든 바텀 시트에 그랩바·수직 스와이프 닫기·배경 탭 닫기와 미저장 변경(`draft`) 보호를 도입하고, 거래 기록 입력·수정 시트의 필드 순서·라벨·2버튼 바 순서·카테고리 칩 반응형 배치·다크/고대비 시맨틱 토큰을 일관화한다.
- 범위: `lib/ui/bottom-sheet-swipe.ts`, `lib/transactions/sheet-draft.ts`, `components/ui/bottom-sheet.tsx`, `components/ui/category-chips.tsx`, `components/ui/memo-field.tsx`, `components/calendar/calendar-quick-add-sheet.tsx`, `components/transactions/transaction-edit-sheet.tsx`, `components/database/bank-memo-rules-section.tsx`(인라인 규칙 수정 2버튼 바 순서 통일), `scripts/domain-tests/10-bottom-sheet-form-consistency.cjs`, `scripts/domain-smoke-test.cjs`, `scripts/domain-tests/06-memo-rules-settings.cjs`(시맨틱 토큰·새 마크업 단언 정합화), `docs/TASKS.md`, `docs/TASKS_ARCHIVE.md`.
- 완료 기준:
  - 모든 바텀 시트 상단에 그랩바가 표시되며, 헤더·그랩바 영역 아래 스와이프 또는 배경 오버레이 탭으로 닫힌다.
  - 바텀 시트 수직 스와이프 판정 순수 함수(`lib/ui/bottom-sheet-swipe.ts`)와 입력·수정 시트 `draft` 판정 순수 함수(`lib/transactions/sheet-draft.ts`)의 경계값 단위 테스트가 통과한다.
  - 소비 입력·수정 시트 모두 미저장 변경이 있을 때 닫기(버튼·스와이프·배경 탭·Escape) 시 버리기 확인창(`ConfirmDialog`)을 표시한다.
  - 소비 입력·수정 시트의 필드 순서가 `사용금액 → 카테고리 → 소비일자 → 메모`로, 금액 라벨과 2버튼 바 순서(`[보조/취소(좌) | 주 실행/저장(우)]`)가 일관되게 정렬된다(파괴적 확인창은 `[취소(좌, 기본 포커스) | 삭제(우)]` 유지).
  - `CategoryChips`가 고정 6열을 벗어나 좁은 폭·텍스트 확대(200%)에서도 잘리지 않는 반응형 배치로 표시된다.
  - 바텀 시트·입력/수정 시트 내부 컨트롤에 `focus-visible` 링과 다크/고대비 시맨틱 토큰이 적용되며 `npm run verify:isolated`가 통과한다.
- 결과:
  - 스와이프·`draft` 순수 판정 모듈(`lib/ui/bottom-sheet-swipe.ts`, `lib/transactions/sheet-draft.ts`): 수직 드래그 이동량(`measureSheetSwipeDrag`), 거리(96px)·속도(최소 32px, 0.45px/ms)·가로 스크롤·내부 스크롤·`busy`·`draft` 분기(`resolveSheetSwipeDismiss`), 거래 기록 입력·수정 시트 초기값 대비 미저장 변경 판정(`hasQuickAddDraft`, `hasTransactionEditDraft`)을 순수 함수로 분리.
  - 공통 시트·칩·메모 필드(`components/ui/bottom-sheet.tsx`, `components/ui/category-chips.tsx`, `components/ui/memo-field.tsx`): 모든 바텀 시트에 상단 그랩바(`data-sheet-grabber`)·그랩바/헤더 수직 스와이프 닫기(`data-sheet-drag-handle`)·배경 오버레이 탭 닫기를 도입. `CategoryChips`를 고정 6열(`grid-cols-6`)에서 `rem` 기반 반응형 자동 배치(`grid-cols-[repeat(auto-fit,minmax(3rem,1fr))]`, `min-h-11`)로 전환. 세 컴포넌트 모두 `focus-visible` 링과 다크/고대비 시맨틱 토큰으로 전환.
  - 시트 일관화(`components/calendar/calendar-quick-add-sheet.tsx`, `components/transactions/transaction-edit-sheet.tsx`, `components/forms/use-spending-form.ts`, `components/database/bank-memo-rules-section.tsx`): 소비 입력·수정 시트 모두 닫기 버튼·스와이프·배경 탭·Escape 시 미저장 변경이 있으면 버리기 확인창(`ConfirmDialog`)으로 보호. 두 시트의 필드 순서를 `사용금액 → 카테고리 → 소비일자 → 메모`로, 금액 라벨(`사용금액`, 통화 코드 / `KRW`)과 하단 2버튼 바(`[취소·알림 무시·항목 삭제(좌) | 저장·수정 저장(우)]`) 및 알림 규칙 인라인 수정 2버튼 바(`[취소(좌) | 수정 저장(우)]`)를 통일하고 시맨틱 다크/고대비 토큰·`focus-visible` 링·`tabular-nums`를 적용.
  - 테스트(`scripts/domain-tests/10-bottom-sheet-form-consistency.cjs`, `scripts/domain-smoke-test.cjs`, `scripts/domain-tests/06-memo-rules-settings.cjs`): TDD(Red → Green) 수직 슬라이스 4건(스와이프 경계값, `draft` 판정, 공통 시트·칩·메모 렌더 계약, 소비 입력·수정·알림 규칙 시트 일관성 계약) 추가. 구 `06-memo-rules-settings.cjs`의 `BottomSheet` 하드코딩 클래스 문자열 단언 3곳을 시맨틱 토큰에 맞게 정합화.
  - 문서 정리: `Task 108`을 `docs/TASKS_ARCHIVE.md`로 이동(`docs/TASKS.md` 10개 항목 유지).
- 검증:
  - `npx tsc --noEmit --incremental false`: 통과 (exit 0).
  - `npm run verify:isolated`: 통과 (exit 0: lint 0 경고, 도메인 140건 [신규 4건 포함], PWA 문법, 프로덕션 빌드, 인증 설정, Origin 49, 단축어 intake 15, route 50).
- 실행하지 못한 항목: iPhone Safari·설치형 PWA·VoiceOver·200% 글꼴 확대 및 실기기 OS 다크/고대비 스와이프 체감 검증 없음. 의존성·DB 변경 없음(`npm audit`, `supabase-access-smoke-test` 생략). 커밋·push·CI·Vercel 배포는 사용자 승인 전.

### Task 119: 비차단 완료 배너 전환 및 브라우저 기본 확인창 통합 (2026-12-03)

- 배경: Apple HIG UI/UX 개선 티켓 03(`.scratch/apple-hig-ui-polish/issues/03-nonblocking-feedback-and-confirm-dialogs.md`). 거래 기록·전기 기록·알림 자동 분류 규칙의 저장·수정·삭제 완료 시 전체 화면을 막던 모달 팝업을 비차단 인라인 배너로 전환하고, 오프라인 배너·당겨서 새로고침에 남아 있던 `window.confirm`을 앱의 `ConfirmDialog`로 통합하며 오프라인 배너 버튼 터치 타겟을 44px 이상으로 상향한다.
- 범위: `components/transactions/transaction-save-complete-popup.tsx`, `components/pwa/pwa-status-banner.tsx`, `components/pwa/pwa-provider.tsx`(필요 시 테스트/컨텍스트 경계 노출), `lib/pwa/pull-refresh.ts`, `components/layout/pull-to-refresh.tsx`, `scripts/domain-tests/11-nonblocking-feedback-confirm-dialogs.cjs`, `scripts/domain-smoke-test.cjs`, `docs/TASKS.md`, `docs/TASKS_ARCHIVE.md`.
- 완료 기준:
  - 거래 기록·전기 기록·알림 규칙의 저장·수정·삭제 완료 시 전체 화면 차단 모달(`inset-0`, `data-app-overlay`, 강제 포커스) 대신 상단 고정 비차단 인라인 배너(`role="status"`, `aria-atomic="true"`, 명시적 44px 닫기 버튼, 시맨틱 토큰·`focus-visible` 링)가 표시된다.
  - 오프라인 배너의 거절 항목 지우기 확인과 당겨서 새로고침의 미저장 입력 경고가 `window.confirm` 없이 앱의 `ConfirmDialog`(`role="alertdialog"`, 취소 기본 포커스)로 동작한다.
  - 오프라인 배너의 `재시도`·`지우기` 버튼 높이가 최소 44px(`min-h-11`/`h-11`) 이상이고, 시맨틱 다크/고대비 토큰과 `focus-visible` 링이 적용된다.
  - 합의된 TDD 테스트 심 4건(비차단 배너 계약, 오프라인 배너·확인창 계약, 당겨서 새로고침 비동기 확인 계약, 전역 `window.confirm` 미사용 회귀)을 추가하고 `npm run verify:isolated`가 통과한다.
- 결과:
  - 비차단 완료 배너(`components/transactions/transaction-save-complete-popup.tsx`): 전체 화면 차단 오버레이(`data-app-overlay`, `inset-0`, 배경 덮개)와 강제 포커스 이동을 제거하고 상단 안전 영역 아래 고정(`pointer-events-none` 래퍼 + `pointer-events-auto` 카드, `role="status"`, `aria-live="polite"`, `aria-atomic="true"`) 비차단 배너로 전환. 명시적 44px(`h-11 w-11`) 닫기 버튼, `focus-visible` 링, 시맨틱 다크/고대비 토큰(`--surface-elevated`, `--border`, `--foreground`, `--text-secondary`, `--accent-soft`/`--accent-strong`, `--danger-bg`/`--danger-fg`)을 적용해 달력·분석·전기·알림 자동 분류 규칙 4개 화면을 일관되게 전환.
  - 오프라인 상태 배너(`components/pwa/pwa-status-banner.tsx`, `components/pwa/pwa-provider.tsx`): `window.confirm`을 제거하고 거절 항목 지우기 확인을 `ConfirmDialog`(`role="alertdialog"`, 취소 기본 포커스, 소비일자·카테고리·금액·메모·사유 표시)로 통합. `재시도`·`지우기` 버튼 높이를 `min-h-11`(44px+)로 상향하고 시맨틱 다크/고대비 토큰과 `focus-visible` 링을 적용. 테스트 경계 주입을 위해 `PwaContext`/`PwaContextValue`를 공개 export.
  - 당겨서 새로고침 확인창(`lib/pwa/pull-refresh.ts`, `components/layout/pull-to-refresh.tsx`): `refreshPageSafely`의 `confirmDiscard`를 비동기(`boolean | Promise<boolean>`)까지 지원하고 확인 대기 후 오프라인/`busy` 전환 시 새로고침을 재차단하도록 확장. `PullToRefresh`의 `window.confirm`을 `ConfirmDialog`(`role="alertdialog"`, 취소 기본 포커스, `data-pull-refresh-confirm` 자기 모달 경합 제외, unmount 시 대기 프라미스 취소 정리)로 교체하고 상태 pill을 시맨틱 토큰으로 전환.
  - 테스트(`scripts/domain-tests/11-nonblocking-feedback-confirm-dialogs.cjs`, `scripts/domain-smoke-test.cjs`, `scripts/domain-tests/06-memo-rules-settings.cjs`, `scripts/domain-tests/07-screens-electric-analytics.cjs`): TDD(Red → Green) 수직 슬라이스 4건 추가. 구 `06-memo-rules-settings.cjs`의 `window.confirm` 문자열 단언 1곳과 구 `07-screens-electric-analytics.cjs`의 팝업 `X` 아이콘/시맨틱 토큰 단언 2곳을 정합화.
  - 문서 정리: `Task 109`를 `docs/TASKS_ARCHIVE.md`로 이동(`docs/TASKS.md` 10개 항목 유지).
- 검증:
  - `npx tsc --noEmit --incremental false`: 통과 (exit 0).
  - `npm run verify:isolated`: 통과 (exit 0: lint 0 경고, 도메인 144건 [신규 4건 포함], PWA 문법, 프로덕션 빌드, 인증 설정, Origin 49, 단축어 intake 15, route 50).
- 실행하지 못한 항목: iPhone Safari·설치형 PWA·VoiceOver·실제 OS 다크/고대비에서의 상단 배너 안전 영역 배치·당겨서 새로고침 확인창 조작감 실기기 검증 없음. 의존성·DB 변경 없음(`npm audit`, `supabase-access-smoke-test` 생략). 커밋·push·CI·Vercel 배포는 사용자 승인 전.
