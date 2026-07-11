# rhojoonviet

베트남 생활비를 VND/KRW 기준으로 기록하고 분석하는 모바일 우선 설치형 웹 가계부입니다. Chrome에서 PWA로 설치하면 일반 Windows 앱처럼 독립 창으로 사용할 수 있습니다.

## 주요 기능

- 소비 입력: VND/KRW 양방향 환산, 카테고리, 날짜, 메모 저장
- 달력: 월별 소비 합계, 날짜별 상세, 거래 수정
- 분석: 월별 카테고리 비율, 금액 목록, 카테고리 상세
- DB: Excel 다운로드, 업로드 미리보기, 기간교체 반영, 메모 검색
- 전기: 계량기 입력 기반 월 사용량과 전기요금 계산
- 선택 접근 제어: 앱 비밀번호와 HttpOnly 쿠키 세션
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
  forms/                소비 입력 폼
  layout/               앱 셸
  pwa/                  설치 안내와 오프라인 상태
  tabs/                 하단 탭 공통 구성
lib/
  analytics/            분석 집계 도메인 함수
  auth/                 앱 비밀번호 세션
  calendar/             달력 날짜/거래 계산
  db-excel/             Excel 다운로드/업로드 파싱
  electric/             전기요금 계산
  fx/                   VND/KRW 환율과 금액 계산
  pwa/                  IndexedDB 소비 대기열
  supabase/             Supabase client lazy initialization
supabase/migrations/   DB 스키마와 RPC SQL
types/                  화면/API 공유 타입
public/sw.js            앱 셸 캐시와 백그라운드 동기화
docs/                   제품, UX, 아키텍처, DB, 작업 문서
```

## 설치

Node.js 20 이상과 npm을 권장합니다. 이 저장소에는 `package-lock.json`이 있으므로 재현 가능한 설치에는 `npm ci`를 사용합니다.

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
EXCHANGE_RATE_PROVIDER_PRIORITY=OPENEXCHANGE,ERAPI
```

주의사항:

- `SUPABASE_SERVICE_ROLE_KEY`는 서버 전용입니다. `NEXT_PUBLIC_` 접두사를 붙이지 않습니다.
- `APP_ACCESS_PASSWORD`를 설정하면 `/login`을 통한 앱 비밀번호 보호가 켜집니다.
- `APP_ACCESS_PASSWORD`를 설정할 때는 `APP_SESSION_SECRET`도 반드시 설정합니다.
- `APP_SESSION_SECRET`은 추측하기 어려운 긴 난수 문자열을 사용합니다.
- 환율 조회는 Open Exchange Rates를 우선 사용하고, 설정에 따라 ExchangeRate-API fallback을 사용합니다.
- 환경 변수가 없어도 빌드는 가능하지만, 저장/조회/환율 기능은 제한됩니다.

## Supabase 준비

Supabase 프로젝트를 만든 뒤 SQL editor 또는 Supabase CLI로 migration을 순서대로 적용합니다.

```text
supabase/migrations/20260511000000_initial_schema.sql
supabase/migrations/20260511001000_replace_transactions_rpc.sql
supabase/migrations/20260512000000_update_transaction_categories.sql
```

현재 MVP는 서버 API가 service role key로 DB에 접근하는 구조입니다. RLS/Auth 도입은 `docs/DECISIONS.md`의 보류 의사결정을 확인한 뒤 진행합니다.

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

`npm test`는 도메인 스모크 테스트, 프로덕션 빌드, API route 스모크 테스트를 순서대로 실행합니다. route 스모크 테스트는 `next start`를 로컬 포트에서 실행하므로, 기본 포트 `3210`을 바꾸려면 `ROUTE_SMOKE_TEST_PORT`를 지정합니다.

## Chrome에 앱으로 설치

PWA 설치와 서비스 워커는 HTTPS 배포 환경 또는 `localhost`의 프로덕션 실행에서 확인합니다.

1. Chrome에서 배포된 앱을 엽니다.
2. 앱의 `rhojoonviet 설치` 안내에서 `설치`를 누릅니다.
3. Chrome 설치 확인창에서 설치하면 주소창 없는 독립 창과 작업 표시줄 아이콘으로 실행됩니다.

`나중에`를 선택하면 설치 안내는 30일 동안 다시 표시되지 않으며, 설치 완료 후에는 다시 표시되지 않습니다.

오프라인에서는 신규 소비 입력만 지원합니다. 입력한 원본 금액과 통화는 기기의 IndexedDB에 대기 상태로 저장되고, 연결이 복구되면 동기화 시점 환율로 VND/KRW 금액을 계산해 Supabase에 저장합니다. 저장 성공을 서버가 확인한 항목만 기기에서 삭제합니다. 달력·분석 조회, 거래 수정·삭제, 전기 입력은 오프라인에서 지원하지 않습니다.

## 배포 전 확인

- Vercel Environment Variables에 `.env.example`의 값을 환경별로 설정합니다.
- 공개 URL에 배포할 때는 Vercel Deployment Protection, 앱 비밀번호, Supabase Auth 중 접근 제어 방식을 확정합니다.
- 앱 비밀번호 방식을 사용할 경우 `APP_ACCESS_PASSWORD`와 `APP_SESSION_SECRET`을 함께 설정합니다.
- Supabase migration 3개가 운영 DB에 적용되어 있어야 합니다.
- 배포 전 `npm run lint`, `npm run build`, `npm test`를 실행합니다.
- Chrome Application 패널에서 Manifest, Service Worker, IndexedDB 대기열을 확인합니다.

## 개발 규칙

작업 전에는 `AGENTS.md`와 `docs/` 문서를 먼저 확인합니다. 특히 다음 정책은 구현 시 반드시 지켜야 합니다.

- 하단 탭은 `소비`, `달력`, `분석`, `전기`, `DB` 5개입니다.
- 모바일에서는 전체 viewport를 사용하고, 데스크톱에서는 390px-430px 폭의 앱 컨테이너를 중앙에 둡니다.
- 금액 계산과 환율 계산은 UI에 흩어두지 않고 도메인 함수로 분리합니다.
- Excel 업로드는 미리보기 후 사용자가 확인한 경우에만 기간교체 방식으로 DB에 반영합니다.
- 공개 배포 전 접근 제어 방식은 반드시 확인합니다.
