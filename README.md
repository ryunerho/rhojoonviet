# rhojoonviet

## 새 컴퓨터 복구와 검증 (2026-10-02)

[복구 안내](docs/RECOVERY.md)를 따라 GitHub의 코드와 외부 계정·환경변수·사용자 데이터 복구를 구분한다. 현재 운영·승인 경계는 [OPERATIONS](docs/OPERATIONS.md), 날짜별 이전 기록은 HANDOFF 문서를 참고한다. 로컬 백업과 상세 QA 로그는 GitHub에 포함하지 않는다.

로컬과 GitHub Quality CI의 기준은 Node22이고 Vercel 운영은 Node24.x이다. 2026-10-19 이 PC 실측은 Node v22.22.2/npm 10.9.7이다. `npm ci` → `npm run verify:isolated` → `npm audit --omit=dev`를 실행한다. 격리 검증은 운영 키가 있는 `.env.local`을 바꾸지 않고 lint/test/build·TypeScript를 수행한다. 개발 서버는 `npm run dev -- --hostname 127.0.0.1`로 명시적으로 loopback에 바인딩한다. 새 PC에서는 아래 현재 PC 경로 대신 실제 checkout 경로를 사용한다.

## 현재 개발 환경 (2026-11-02)

- 개발 루트: WSL `/home/ryunerho/projects/rhojoon`. Windows의 예전 `C:\Users\ryune\Rhojoonviet\Source`는 2026-11-02에 지웠다.
- 운영 DB 백업: WSL `/home/ryunerho/projects/Backups`(저장소 기준 `../Backups`). `node scripts/backup-supabase.mjs ../Backups`로 만든다. Git에 올리지 않는다.
- 도구는 모두 WSL에 설치된 것을 쓴다: Node·npm(`~/.local/node`), `gh`, Vercel CLI, Git(`core.autocrlf=input`). Supabase CLI는 `npx --yes supabase@2.113.0`.
- 현재 규칙은 [CLAUDE.md](CLAUDE.md)를 따른다. 아래 날짜별 절은 당시 기록이다.

## 개발·운영 환경 기록 (2026-09-28)

당시 개발 루트는 `C:\Users\ryune\Rhojoonviet\Source`였다(2026-11-02 삭제, 현재는 위 WSL 경로). GitHub/Vercel/Supabase 연결과 기존 로컬 `.env.local` 복구를 완료했다. 아래 9월 25일 이전 안내는 당시 기록이며 최신 상태·운영 범위·남은 백업 작업은 [운영 안내](docs/OPERATIONS.md)를 따른다. 로컬 설정은 Vercel 운영 환경변수의 전체 복제본이 아니다.

운영 키를 사용하지 않는 검증은 `npm run verify:isolated`로 실행한다. 이 명령은 lint와 `npm test`(production build 포함)를 실행하며 `.env.local`을 수정하지 않는다. 운영 키가 있는 로컬 개발은 운영 DB를 사용할 수 있으므로 승인 범위를 확인하고 `npm run dev -- --hostname 127.0.0.1`로 실행한다.

## 새 PC / 새 에이전트 시작

2026-09-25 이전 준비본이다. [인수인계·복원 안내](docs/HANDOFF.md)를 먼저 읽는다. 운영 .env.local은 이 사본에 없으며 별도 암호화 복구가 필요하다. 현재 PC Node 22.22.2/npm 10.9.7, CI Node 22, Next 최소 Node 20.9.0이다. 잠금 파일을 유지하여 npm ci → npm run lint → npm test를 운영 키 없이 수행한 뒤 승인된 운영 연결을 복구한다. 운영 URL: https://rhojoonviet.vercel.app/ . 전체 DB·outbox·외부 사본 상태는 HANDOFF와 ../Backups/20260925-163352/manifest.json을 확인한다.

베트남 생활비를 VND/KRW 기준으로 기록하고 분석하는 모바일 우선 설치형 웹 가계부입니다. Chrome에서 PWA로 설치하면 일반 Windows 앱처럼 독립 창으로 사용할 수 있습니다.

## 주요 기능

- 달력: 월별 소비 합계, 날짜별 상세, 빠른 소비 입력과 거래 수정
- 분석: 월별 카테고리 비율, 금액 목록, 카테고리 상세
- 계산: VND/KRW·USD/KRW 환산, 환율 상태, VND 기준 환차익/손 계산
- DB: Excel 다운로드, 업로드 미리보기, 기간교체 반영, 메모 검색
- 전기: 계량기 입력 기반 월 사용량과 전기요금 계산
- 운영 접근 제어: 앱 비밀번호와 HttpOnly 서명 쿠키 세션
- PWA: Chrome 설치, 독립 창 실행, 오프라인 앱 셸
- 오프라인 소비 입력: 기기 대기열, 자동 동기화, 수동 재시도, 중복 저장 방지

## 기술 스택

- Next.js App Router 16
- React 19
- TypeScript
- Tailwind CSS 4
- Supabase PostgreSQL
- ExcelJS
- lucide-react
- Vercel 배포 전제

## 프로젝트 구조

```text
app/
  api/                  Next.js API Routes
  login/                앱 비밀번호 로그인 화면
  page.tsx              모바일 앱 셸 진입점
components/
  analytics/            분석 탭
  calendar/             달력 탭
  database/             DB 탭
  electric/             전기 탭
  forms/                달력 소비 입력/수정과 계산 폼
  layout/               앱 셸
  pwa/                  설치 안내와 오프라인 상태
  tabs/                 하단 탭 공통 구성
lib/
  analytics/            분석 집계 도메인 함수
  auth/                 앱 비밀번호 세션
  calendar/             달력 날짜/거래 계산
  db-excel/             Excel 다운로드/업로드 파싱
  electric/             전기요금 계산
  fx/                   VND/KRW·USD/KRW 환율과 금액 계산
  pwa/                  IndexedDB 소비 대기열
  supabase/             Supabase client lazy initialization
supabase/migrations/   DB 스키마와 RPC SQL
types/                  화면/API 공유 타입
public/sw.js            앱 셸 캐시와 백그라운드 동기화
docs/                   제품, UX, 아키텍처, DB, 작업 문서
```

## 설치

현재 운영 환경과 맞춘 Node.js24.x와 npm을 기준으로 합니다(CI는22, Next의 최소 버전은20.9.0). 이 저장소에는 `package-lock.json`이 있으므로 재현 가능한 설치에는 `npm ci`를 사용합니다.

```bash
npm ci
```

로컬 환경 변수 파일을 만듭니다.

```bash
cp .env.example .env.local
```

`.env.local`에 필요한 값을 채웁니다.

```text
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

APP_ACCESS_PASSWORD=
APP_SESSION_SECRET=
APP_ACCESS_MAX_AGE_DAYS=30

OPEN_EXCHANGE_APP_ID=
OPEN_EXCHANGE_BASE_URL=https://openexchangerates.org/api/latest.json
ERAPI_EXCHANGE_RATE_URL=https://open.er-api.com/v6/latest/USD
EXCHANGE_RATE_TIMEOUT_MS=5000
EXCHANGE_RATE_CACHE_MAX_AGE_HOURS=72
EXCHANGE_RATE_REFRESH_MIN_AGE_MINUTES=15
EXCHANGE_RATE_LOG_RETENTION_DAYS=365
EXCHANGE_RATE_PROVIDER_PRIORITY=OPENEXCHANGE,ERAPI
```

주의사항:

- `SUPABASE_SERVICE_ROLE_KEY`는 서버 전용입니다. `NEXT_PUBLIC_` 접두사를 붙이지 않습니다.
- 개발 환경에서는 `APP_ACCESS_PASSWORD`가 없어도 실행할 수 있습니다.
- 운영 환경에서는 `APP_ACCESS_PASSWORD`와 `APP_SESSION_SECRET`이 모두 필수이며, 하나라도 없으면 앱이 접근을 거부합니다.
- `APP_SESSION_SECRET`은 추측하기 어려운 긴 난수 문자열을 사용합니다.
- 환율 조회는 Open Exchange Rates를 우선 사용하고, 설정에 따라 ExchangeRate-API fallback을 사용합니다.
- 환경 변수가 없어도 빌드는 가능하지만, 저장/조회/환율 기능은 제한됩니다.

## Supabase 준비

Supabase 프로젝트를 만든 뒤 SQL editor 또는 Supabase CLI로 migration을 순서대로 적용합니다.

```text
supabase/migrations/20260511000000_initial_schema.sql
supabase/migrations/20260511001000_replace_transactions_rpc.sql
supabase/migrations/20260512000000_update_transaction_categories.sql
supabase/migrations/20260811000000_lock_down_public_data.sql
supabase/migrations/20260811001000_harden_transaction_import.sql
supabase/migrations/20260811002000_add_usd_exchange_rate_cache.sql
supabase/migrations/20260811003000_atomic_electric_readings.sql
supabase/migrations/20260811004000_keep_legacy_import_compatible.sql
```

운영 테이블은 RLS가 활성화되어 있고 `anon`/`authenticated`의 직접 권한은 제거되어 있습니다. 앱 데이터는 서버 API의 service role을 통해서만 접근합니다. Supabase Auth를 도입할 때는 사용자별 RLS 정책을 별도로 설계합니다.

운영 DB를 변경하기 전에는 JSON 백업을 생성할 수 있습니다.

```bash
node scripts/backup-supabase.mjs <output-directory>
```

권한 변경 뒤에는 익명 접근 차단과 service role 접근을 함께 확인합니다.

```bash
node scripts/supabase-access-smoke-test.mjs
```

## 실행 명령어

개발 서버:

```bash
npm run dev
```

기본 접속 주소:

```text
http://localhost:3000
```

프로덕션 빌드:

```bash
npm run build
```

빌드 결과 실행:

```bash
npm run start
```

Lint:

```bash
npm run lint
```

도메인 스모크 테스트:

```bash
npm run test:domain
```

API route 스모크 테스트:

```bash
npm run test:routes
```

전체 검증:

```bash
npm test
```

`npm test`는 도메인·PWA 스모크 테스트, 프로덕션 빌드, 운영 인증 설정 누락 차단 테스트, 인증된 API route 스모크 테스트를 순서대로 실행합니다. route 스모크 테스트는 `next start`를 로컬 포트에서 실행하므로, 기본 포트 `3210`을 바꾸려면 `ROUTE_SMOKE_TEST_PORT`를 지정합니다.

`main` push와 pull request에서는 GitHub Actions가 `npm ci`, lint, 전체 테스트·빌드, 운영 의존성 감사를 동일하게 실행합니다.

## Chrome에 앱으로 설치

PWA 설치와 서비스 워커는 HTTPS 배포 환경 또는 `localhost`의 프로덕션 실행에서 확인합니다.

1. Chrome에서 배포된 앱을 엽니다.
2. 앱의 `rhojoonviet 설치` 안내에서 `설치`를 누릅니다.
3. Chrome 설치 확인창에서 설치하면 주소창 없는 독립 창과 작업 표시줄 아이콘으로 실행됩니다.

`나중에`를 선택하면 설치 안내는 30일 동안 다시 표시되지 않으며, 설치 완료 후에는 다시 표시되지 않습니다.

오프라인에서는 신규 소비 입력만 지원합니다. 입력한 원본 금액과 통화는 기기의 IndexedDB에 대기 상태로 저장되고, 연결이 복구되면 동기화 시점 환율로 VND/KRW 금액을 계산해 Supabase에 저장합니다. 저장 성공을 서버가 확인한 항목만 기기에서 삭제합니다. 달력·분석 조회, 거래 수정·삭제, 전기 입력은 오프라인에서 지원하지 않습니다.

## 배포 전 확인

- Vercel Environment Variables에 `.env.example`의 값을 환경별로 설정합니다.
- 운영 및 Preview 환경에 앱 비밀번호를 사용할 경우 `APP_ACCESS_PASSWORD`와 `APP_SESSION_SECRET`을 함께 설정합니다.
- Supabase migration이 운영 DB에 순서대로 적용되어 있어야 합니다.
- `node scripts/supabase-access-smoke-test.mjs`로 익명 Data API 접근이 거부되는지 확인합니다.
- 배포 전 `npm run lint`, `npm run build`, `npm test`를 실행합니다.
- 의존성 변경 후 `npm audit --omit=dev`를 실행합니다.
- Chrome Application 패널에서 Manifest, Service Worker, IndexedDB 대기열을 확인합니다.

## 개발 규칙

작업 전에는 `AGENTS.md`와 `docs/` 문서를 먼저 확인합니다. 특히 다음 정책은 구현 시 반드시 지켜야 합니다.

- 하단 탭은 `달력`, `분석`, `계산`, `전기`, `DB` 5개입니다.
- 소비 입력과 수정은 달력 탭에서 처리하고, 계산 탭은 소비 데이터를 저장하지 않습니다.
- 모바일에서는 전체 viewport를 사용하고, 데스크톱에서는 390px-430px 폭의 앱 컨테이너를 중앙에 둡니다.
- 금액 계산과 환율 계산은 UI에 흩어두지 않고 도메인 함수로 분리합니다.
- Excel 업로드는 미리보기 후 사용자가 확인한 경우에만 기간교체 방식으로 DB에 반영합니다.
- 운영 앱은 인증 환경 변수가 누락되어도 열리지 않는 fail-closed 상태를 유지합니다.
