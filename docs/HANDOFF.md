# Rhojoonviet 이전·개발 맥락 인수인계

> 2026-10-02: 아래는 9월25일 당시 기록이다. 새 PC의 현재 절차는 [RECOVERY](RECOVERY.md), 운영 상태는 [OPERATIONS](OPERATIONS.md)를 우선 확인한다. 이 문서의 로컬 경로·백업·미커밋 상태·승인 범위를 현재 상태로 확대하지 않는다. 여기서 언급한 백업/비밀 파일과 상세 산출물은 GitHub에 포함되지 않는다.

기준: 2026-09-25, main / `0fbbe5bbb4b6d515b7a639e3578295c28d7a20ca`. 접근 가능한 대화·요약, 코드·문서·Git만 근거로 삼았으며 과거 대화 전체 복제본이 아니다.

## 1. 먼저 읽기와 경계

AGENTS.md → 이 문서 → README.md → PRODUCT_SPEC, UX_SPEC, ARCHITECTURE, DATABASE_SCHEMA, IMPLEMENTATION_PLAN, TASKS, DECISIONS 순으로 읽는다.

- 원본(보존): `C:\Users\ryune\OneDrive\문서\ChatGPT\rhojoonviet`
- 준비본: `C:\Users\ryune\Rhojoonviet\Source`
- 자료: `C:\Users\ryune\Rhojoonviet\Backups\20260925-163352`
- 운영 앱: https://rhojoonviet.vercel.app/ (사용자 제공)
- GitHub: https://github.com/ryunerho/rhojoonviet.git
- Vercel: https://vercel.com/ryunerhos-projects/rhojoonviet
- Supabase: https://mocxybadypyriuiwjaqt.supabase.co / ref `mocxybadypyriuiwjaqt`

새 PC에서는 실제 복원 Source를 기준으로 상대경로를 사용한다. 이번 승인은 원본 보존·복사·문서·백업·격리 검증에 한정된다. 삭제/초기화/기존 파일 덮어쓰기, commit/push, 배포, 운영 DB 쓰기/복원/migration/권한 변경, outbox 재전송은 별도 승인이다. 앱 코드·잠금 파일·migration은 변경하지 않았다. 문서는 준비본의 미커밋 인수인계 자료다.

## 2. 목적·사용자 우선순위

베트남 생활비를 VND/KRW로 기록·분석하는 개인 단일 사용자 모바일 우선 가계부다. 달력에서 빠르게 입력하는 흐름이 핵심이다. 사용자는 현재 UI/UX와 기능을 좋아하며 이전을 이유로 재설계하지 않기를 원한다.
과거 PC 포맷으로 로컬 이력을 잃었지만 GitHub·Vercel·Supabase를 바탕으로 개발을 재개했다. 이번 목표는 코드뿐 아니라 결정·문제 해결 맥락·복구 방법의 보존이다.
초기 소비 탭의 입력은 달력으로 통합됐고 해당 탭은 계산으로 전환됐다. USD는 보조 계산에 추가됐으며 최종 소수점 규칙은 한 자리다. 과거 두 자리 규칙을 되살리지 않는다.
제외 범위: 계산 탭 소비 저장, 분석의 임의 기간 선택 UI, 회원가입·가족 공유·Supabase Auth, 네이티브 앱·Windows 패키지. 범위 제외와 구현 실패를 구분한다. GitHub 로그인 창이 사라져 사용자가 곤란을 겪은 적이 있으므로 사용자 인증 완료 전 창·절차를 임의 종료하지 않는다.

## 3. 반드시 유지할 규칙

| 기능 | 최신 규칙 | 근거 |
|---|---|---|
| 레이아웃 | 달력–분석–계산–전기–DB. 모바일 전체 viewport, 데스크톱 390~430px | AGENTS 4~6절 |
| 입력 | 날짜 더블클릭/더블탭/길게 누르기 및 Enter/Space | components/calendar |
| 키보드 | 신규/수정 VND·KRW Tab→메모. Shift+Tab·카테고리/날짜 직접 선택 유지. 일반 Enter 저장, 한글 조합 중 저장 방지 | lib/input, Task 13 |
| 색상 | 표시 총액은 모두 포함. 색상용 일별/월 금액에서 주거·기타 제외. 다른 카테고리가 있는 날짜만 분모 | lib/calendar/transactions.ts, D-025 |
| 경계 | 평균 80% 미만 초록, 120% 초과 빨강, 경계 포함 그 사이 노랑. 제외 항목만 있는 날 회색 | BigInt 비교 |
| 분석 | 월별 전체 카테고리 합계/비율. 색상 제외를 분석 총액 제외로 확대 금지 | lib/analytics, D-015 |
| 계산 | KRW 공유. VND→KRW→USD / USD→KRW→VND. 원본 한 통화만 직접 입력 | lib/fx/money.ts, D-026 |
| 숫자/복사 | VND·KRW 정수, USD/환율 표시 한 자리. 자동 계산값 더블클릭/더블탭 복사, 콤마·소수점 포함/통화 코드 제외 | calculator-amount-input.tsx |
| 환율 | 1 VND당 KRW. 원본 통화·금액과 저장 환율/두 통화 금액 보존. 과거 자동 재환산 금지 | D-009/D-014 |
| 전기 | 월 첫 기록 기준, 4,400 VND. history는 이전 기록 간 일수. 동일 날짜 upsert·단조 증가 원자 검증 | lib/electric, D-013/D-021 |
| Excel | 거래 9필드, preview 서명 10분/파일해시/범위/기존 행 수, 2MB·5,000행. 확인 후 원자 기간교체 | lib/db-excel, D-012/D-020 |
| 삭제 | 확인 후 hard delete, 복구함 없음 | D-024 |
| 보안 | 앱 비밀번호·HttpOnly 서명 쿠키. 운영 누락 fail-closed. service role 서버 전용, RLS·직접 권한 제한 | proxy.ts, lib/auth, D-018/D-019 |
| 오프라인 | 신규 소비만 outbox, 동기화 시점 환율, UUID 멱등, 서버 확인 후 대기열 삭제 | lib/pwa, D-017 |

주거·기타 금액만 크게 바꿔도 다른 날 색상이 바뀌면 회귀다. 제외 항목과 식비/생활이 섞인 날은 분모에 포함한다. 화면의 반올림 k 값이 아닌 저장 정수로 비교한다.

## 4. 개발 이력과 확인 수준

- 61554c9 / 0fdd9fe: PWA/outbox, 터치 스크롤·입력 제스처 충돌 대응.
- ba789f6 / 5eb843b: 메모 Enter 저장, 소비→계산 탭 전환.
- 8857742: 실제 환율 로드 후 열 정렬, USD 한 자리.
- 59f269d: 인증·Supabase 권한·Excel·전기·환율·PWA 보강.
- 14e8e29 → e53030f: 기타 제외 후 사용자 재설명에 따라 평균 분모까지 정정.
- a950968: 오래된 PWA 자산 갱신. 색상 계산 오류와 별도 이슈다.
- 6d9209e: 공유 KRW 통화 연동.
- 42881d4: 계산 결과 복사.
- 0fbbe5b: 신규/수정 VND·KRW Tab→메모.

현재 코드/Git에서 구현을 확인했다. 요구는 접근 가능한 대화와 DECISIONS 근거다. 2026-09-09 테스트·모의 브라우저 QA·push 성공은 이전 요약의 기록이며 이번 실행 결과와 구분한다. 실제 iPhone/현재 운영 데이터 QA까지 확인한 것은 아니다. 제안 / 승인 / 구현 / 자동 테스트 / 운영·사용자 QA / 미확인·보류를 구분한다.

## 5. 코드 지도·흐름

UI → Next.js API → lib/supabase/server.ts service role → Supabase.
app/page.tsx는 `/` 및 ?tab=calendar|analytics|calculator|electric|database, 예전 spending→calculator 해석을 지원한다.

- components/calendar/calendar-view.tsx: 달력·색상. calendar-quick-add-sheet.tsx: 신규 입력.
- components/transactions/transaction-edit-sheet.tsx: 달력/분석/DB 검색 공통 수정. use-transaction-edit.ts: 저장.
- components/forms/use-spending-form.ts: 신규 저장. exchange-calculator.tsx / use-exchange-calculator.ts: 계산 UI/상태.
- lib/fx/money.ts: 환산. server-exchange-rate.ts: 제공자·캐시·로그.
- lib/db-excel, app/api/transactions/import: Excel 검증·기간교체.
- lib/electric, supabase/migrations: 전기 계산/RPC.
- components/pwa/pwa-provider.tsx, lib/pwa/transaction-outbox.ts, public/sw.js: 설치·기기 저장·동기화.
- lib/client: 메모리 조회 캐시이며 원본 DB가 아님.
- scripts/domain-smoke-test.cjs, route-smoke-test.mjs, auth-config-smoke-test.mjs: 정식 검증.

## 6. 데이터 위치·백업 한계

운영 DB: transactions, electric_meter_readings, exchange_rate_logs. migration 8개는 스키마 이력이지 사용자 데이터가 아니다. DATABASE_SCHEMA를 함께 읽는다.
기기/브라우저/origin별 IndexedDB: rhojoonviet-pwa / transaction-outbox / clientTransactionId. 앱을 온라인으로 열거나 연결이 복구되면 자동 동기화될 수 있다. 확인을 이유로 운영 쓰기를 하지 않는다. 대기열 내보내기/재전송은 사용자와 범위를 확인한다.
localStorage의 rhojoonviet:pwa-installed, rhojoonviet:pwa-install-dismissed-until은 재생성 가능한 설치 안내다. 쿠키·앱 셸 캐시는 소비 원본과 구분한다.
사용자는 기존 별도 DB 백업/Excel 원본이 없다고 답했다. 원격 제공자 자동 백업/복구 수단은 별도 확인한다.
기존 scripts/backup-supabase.mjs는 정렬 없는 1,000행 페이지·3테이블 순차 JSON 백업이다. 단일 스냅샷·스키마·권한·숫자 정밀도·복원 검증을 보장하지 않는다. Excel도 거래 ID·시각·전기·환율·권한을 담지 않는다. 둘만으로 전체 복구 완료라고 하지 않는다.
supabase/.temp/remote-schema.sql은 조사 당시 0바이트였다. 연결 캐시를 유효한 백업으로 오해하지 않는다.
전체 DB는 읽기 전용 PostgreSQL 일관 스냅샷 논리 백업을 우선한다. public 객체·RPC·RLS·권한을 포함하고 별도 승인한 격리 DB에서 복원한다. 관리 스키마/역할이나 운영 데이터를 덮어쓰지 않는다.

## 7. 환경변수·인증 복구

실행 확인: Node 24.19.0/npm 11.17.0. CI Node 22. lockfile v3 유지. Next 16.3.0 최소 Node >=20.9.0. Windows Git 셸이 basename/sed를 못 찾은 이력이 있어 완전한 Git 설치와 PATH를 확인한다. 소스의 사용자 절대경로 의존성은 발견되지 않았다.
보존한 .next/amount-tab-check.cjs는 외부 Playwright와 Edge가 필요한 수동 테스트이며 앱 필수 의존성이 아니다.

| 변수 | 용도·복구 |
|---|---|
| NEXT_PUBLIC_SUPABASE_URL | 기존 프로젝트 URL |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | 익명키. Data API 권한을 다시 열지 않음 |
| SUPABASE_SERVICE_ROLE_KEY | 서버 DB 접근. Supabase 프로젝트 키 관리. public 접두사 금지 |
| APP_ACCESS_PASSWORD / APP_SESSION_SECRET | 운영 필수. 기존 암호화 env에서 복구. 임의 rotation/Vercel 덮어쓰기 금지 |
| APP_ACCESS_MAX_AGE_DAYS | 기본 30일 |
| OPEN_EXCHANGE_APP_ID | Open Exchange Rates 계정의 서버 키 |
| OPEN_EXCHANGE_BASE_URL | 기본 https://openexchangerates.org/api/latest.json |
| ERAPI_EXCHANGE_RATE_URL | 기본 https://open.er-api.com/v6/latest/USD; 키 포함 URL이면 비밀 |
| EXCHANGE_RATE_TIMEOUT_MS | 기본 5000 |
| EXCHANGE_RATE_CACHE_MAX_AGE_HOURS | 기본 72 |
| EXCHANGE_RATE_REFRESH_MIN_AGE_MINUTES | 기본 15; 로컬 env에 없음 |
| EXCHANGE_RATE_LOG_RETENTION_DAYS | 기본 365; 로컬 env에 없음 |
| EXCHANGE_RATE_PROVIDER_PRIORITY | 기본 OPENEXCHANGE,ERAPI |

GitHub·Vercel CLI 인증, Supabase 개인 토큰(sbp), service role, PostgreSQL 비밀번호는 서로 다르다. .env.local이 모든 인증을 복구하지 않는다. 2FA·계정 복구는 사용자 관리다. 키/비밀번호는 채팅·문서·로그에 기록하지 않는다.
원본 env는 원본에만 보존하고 일반 Source에는 넣지 않는다. 암호화 결과·복구 수단은 Backups 안내/manifest에서 확인한다. 복구키 없는 암호화 파일만으로 완료 판정하지 않는다.

## 8. 새 PC 복원 순서

1. 외부 사본 manifest 해시와 암호화 자료의 복호화 가능성을 확인한다. 백업 자체에 덮어쓰지 않는다.
2. Source/.git을 새 작업 경로에 복원하고 git status, git rev-parse HEAD, git fsck --full 확인. 문서 미커밋 변경은 의도된 것일 수 있다.
3. 기록한 Node/npm/Git을 설치하고 Source에서 npm ci. 의존성/잠금 파일 업그레이드 금지.
4. 운영 env 파일과 상위 셸 자격증명이 없는 환경에서 npm run lint, npm test. test에 build 포함. Google Fonts 빌드 다운로드가 필요할 수 있다.
5. 로컬 서버는 loopback에만 바인딩. 테스트 포트 3210/3211. 모의 테스트에 운영 API를 연결하지 않는다.
6. 암호화 env는 별도 보안 폴더로 먼저 복원하고 출력하지 않는다. 테스트 후 사용자 운영 연결 승인 시에만 .env.local로 배치한다. Vercel 환경변수는 별개이며 자동 업로드하지 않는다.
7. 계정 재로그인 후 기존 프로젝트 identity/배포 브랜치 확인. deploy/push/migration은 별도 승인.
8. 운영 URL의 PWA 재설치. 기존 outbox 보존 확인 후 재전송은 별도 승인.

GET /api/exchange-rate도 exchange_rate_logs insert/delete를 수행할 수 있다. 운영 env로 앱을 열면 단순 읽기 테스트가 아니다. supabase-access-smoke-test도 RPC 호출이 있어 자동 실행하지 않는다.

## 9. 이번 상태·미완료와 다음 작업

직접 확인: 원본 clean main/0fbbe5b, GitHub main 동일(ls-remote), 396개 파일 복사/해시 일치, bundle verify와 복사본 fsck 통과. 기존 dangling tree 3개는 보존했으며 손상 오류는 없었다. refs/codex 보조 참조는 과거 대화 전체가 아니다.
npm ci 새 설치, lint, npm test 통과. 도메인 14개, PWA 구문, production build, 인증 설정 fail-closed, API 검증 11개 및 로그인 경계 포함. 기존 의존성 deprecated 경고와 unrs-resolver install-script 승인 미설정 경고가 있었으나 설치/검증은 성공했고 의존성을 변경하지 않았다. 이번 새 PC·iPhone 검증은 아니다.
보존한 브라우저 스크립트도 이번에 실행하여 신규/수정 VND·KRW 4경로의 Tab→메모, Shift+Tab, 직접 선택, 포커스 트랩, Enter 저장을 모의 API로 확인했다. 운영 DB 쓰기 없음. evidence/browser-tab.log 참조.
암호화 도구는 공개 .env.example과 합성 테스트 키로 왕복 복호화·해시·변조 거부를 검증했다. 첫 실행의 Git GnuPG 경로 형식 오류를 수정하고 재검증했다. 실제 운영 env 암호화는 복구 방식 선택 대기이며 이 합성 테스트를 비밀 백업 완료로 오해하지 않는다.
Vercel inspect는 2026-09-09 생성 production 배포 dpl_HGR3qDfYigUXnooRb5PULXMDqmn2를 Ready로 보고했다. 업데이트 worker timeout 경고 후 조회는 성공했다. 배포 SHA·실제 기능 QA는 이 결과만으로 확인되지 않는다.
최종 실행 상태: Source 기준 ../Backups/20260925-163352/manifest.json 및 evidence 로그.

미확인: 운영 배포 SHA, 실제 원격 스키마/권한·자동 백업, 전체 DB 스냅샷/격리 복원, 기기별 outbox, 복구키 별도 보관·계정 2FA, 사용자 직접 외부 복사·재읽기, 실제 새 PC/iPhone QA.
문서 차이: lib/domain 및 refresh POST는 초기 초안, Excel 전체 백업 표현은 과대, 로그인 제외는 회원가입 범위, Shift+Enter를 가로채지 않아 “줄바꿈 없음”과 다름. 이번에 기능을 바꾸지 않는다. P-002/P-005/P-008 보류와 월 첫 기록·고정 팔레트·단일 앱 셸 기본 가정을 유지한다.
후속 제안(미승인): 브라우저 회귀 테스트 정식 편입, DB 백업/복원 자동화, 문서·동작 차이 정리. 우선 이전 미완료 항목을 해결한다.

## 10. 외부 복사·새 에이전트 시작 프롬프트

사용자는 외장 하드/다른 PC에 나중에 직접 복사한다. 이 C: 준비본만으로 포맷 가능 판정을 내리지 않는다. Source와 Backups를 보존하고 node_modules/.next 생성물은 제외 가능하다. 복구키는 암호화 사본과 별도 보관한다. 외부 사본을 재읽어 해시와 복호화를 확인한다. 대기열·복구키·외부 사본 미확인 시 포맷을 보류한다.

> 이 폴더는 Rhojoonviet 가계부 이전 준비본이다. 실제 Source 루트와 Git 상태를 확인하고 AGENTS.md → docs/HANDOFF.md → README.md → AGENTS의 7개 문서를 읽어라. 기존 대화를 안다고 가정하지 마라. 확정 요구, 실제 구현, 과거 테스트, 이번 검증, 미확인 상태를 구분해 요약하라. 모바일 UI, 달력 색상 분모/제외, 저장 환율, 통화 연동, 키보드·복사 UX, 보안과 오프라인 규칙을 보존하라. 원본/준비본/운영 DB/기기 outbox를 구분하라. 내가 이어서 요청하는 단일 작업만 수행하고 배포·운영 DB 변경·commit/push·삭제 권한을 추정하지 마라.
