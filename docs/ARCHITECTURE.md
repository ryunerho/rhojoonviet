# 아키텍처 문서

> 2026-10-14 통화 기능 업데이트: 앱 셸은 기존 `database` 탭 ID를 유지하고 화면 이름·아이콘은 설정/톱니바퀴로 표시한다. `AppSettingsProvider`가 서버 설정과 환율 API의 전체 표준 통화별 KRW 환율을 공유한다. 거래는 `input_currency`, `input_amount`, `input_to_krw`를 보존하고 VND/KRW 호환 필드는 계속 저장한다. 달력·분석은 모든 거래의 저장 KRW 금액을 선택 통화로 화면 환산하며 DB의 과거 행을 변경하지 않는다. 전기 요금 단가는 `app_settings`에서 편집하며 `upsert_electric_reading_multi_currency`가 읽기별 단가·통화·환율 스냅샷을 원자적으로 저장한다. DB migration 적용 전에는 새 런타임을 운영에 배포하지 않는다.

> 2026-09-25 구현 안내: 5절 refresh POST는 초기 초안이며 현재 GET /api/exchange-rate만 구현되어 있다. GET도 로그 저장/정리를 할 수 있다. 6절 lib/domain은 예상 경로이며 실제 lib/fx, calendar, analytics, electric, db-excel, input에 분리되어 있다. 로그인 없는 개인 앱 설명은 회원가입 범위이며 앱 비밀번호 접근 제어는 존재한다. 초기 맥락은 보존하고 실제 지도는 HANDOFF 참조.

## 1. 기술 스택

- Next.js App Router
- TypeScript
- Supabase PostgreSQL
- Vercel
- 모바일 우선 UI
- PWA 우선 확장 구조

MVP는 웹 앱으로 구현하지만, 화면 구조와 도메인 로직은 향후 모바일 앱으로 옮기기 쉽게 분리한다.

## 2. 전체 구조

현재 구조는 다음과 같다.

```text
app/
  api/
    electric-readings/
    exchange-rate/
    login/
    logout/
    transactions/
  login/
  page.tsx
components/
  analytics/
  calendar/
  database/
  electric/
  forms/
  layout/
  pwa/
  tabs/
  transactions/
  ui/
lib/
  analytics/
  api/
  auth/
  calendar/
  db-excel/
  electric/
  fx/
  pwa/
  supabase/
types/
public/
  sw.js
```

## 3. 라우팅 전략

MVP에서는 모바일 앱형 단일 화면 경험을 우선한다.

- `/`에서 앱 셸을 렌더링한다.
- 하단 탭 상태에 따라 달력, 분석, 계산, 전기, DB 화면을 전환한다.
- 필요하면 내부적으로 쿼리 파라미터를 사용해 탭 상태를 보존한다.
  - 예: `/?tab=calendar`
  - 향후 화면별 URL이 필요하면 `/calendar`, `/analytics`, `/calculator`, `/electricity`, `/database`로 분리할 수 있다.

## 4. 데이터 접근 전략

클라이언트는 Supabase 테이블에 직접 접근하지 않고 Next.js API Route 또는 Server Action을 통해서만 접근한다. 운영 테이블은 RLS가 활성화되어 있고 `PUBLIC`, `anon`, `authenticated` 권한이 제거되어 있으며, 서버의 service role만 데이터에 접근한다.

이유:

- MVP에서 로그인 없는 개인용 앱을 운영할 수 있다.
- DB 서비스 키와 정책을 서버에 숨길 수 있다.
- Excel 업로드 같은 위험 작업을 서버 트랜잭션으로 처리할 수 있다.
- 향후 Supabase Auth를 붙일 때 `user_id` 필터링을 서버 계층에 추가하기 쉽다.

## 5. 서버 API 초안

### 거래

- `GET /api/transactions`
  - 기간, 카테고리, 페이지 조건으로 소비 내역 조회
- `POST /api/transactions`
  - 소비 내역 생성
- `POST /api/transactions/offline-sync`
  - 오프라인 대기 항목을 동기화 시점 환율로 변환해 멱등 저장
- `PATCH /api/transactions/:id`
  - 소비 내역 수정
- `DELETE /api/transactions/:id`
  - 소비 내역 삭제

### 달력

- `GET /api/transactions/calendar?month=YYYY-MM`
  - 선택 월의 날짜별 합계와 항목 목록 조회

### 분석

- `GET /api/transactions/analytics?from=YYYY-MM-01&to=YYYY-MM-DD`
  - 분석 탭의 선택 월 시작일과 종료일 범위로 카테고리별 합계와 비율 조회
  - UI는 임의 시작일/종료일 선택을 제공하지 않고 월 선택만 제공

### 환율

- `GET /api/exchange-rate`
  - 최신 VND/KRW와 USD/KRW 환율 조회
- `POST /api/exchange-rate/refresh`
  - 환율 새로고침

### 전기

- `GET /api/electric-readings?month=YYYY-MM`
  - 선택 월 계량기 기록과 요약 조회
- `POST /api/electric-readings`
  - 계량기 입력 저장
- `PATCH /api/electric-readings/:id`
  - 계량기 입력 수정

### DB 관리

- `GET /api/transactions/export`
  - Excel 다운로드
- `POST /api/transactions/import/preview`
  - Excel 업로드 파일 검증과 미리보기
- `POST /api/transactions/import/commit`
  - 미리보기된 내용을 기간교체 방식으로 반영

## 6. 도메인 로직 분리

다음 로직은 UI 컴포넌트에 직접 두지 않고 `lib/domain`에 분리한다.

- VND/KRW 환산
- USD/KRW 보조 환산
- 금액 포맷
- 거래 입력 검증
- 달력 월 범위 계산
- 분석 월별 카테고리 비율 계산
- Excel 업로드 검증
- 전기요금 계산

예상 파일:

- `lib/domain/money.ts`
- `lib/domain/exchange-rate.ts`
- `lib/domain/transactions.ts`
- `lib/domain/calendar.ts`
- `lib/domain/analytics.ts`
- `lib/domain/electricity.ts`
- `lib/domain/import-policy.ts`

## 7. 환율 구조

거래 저장과 분석은 VND/KRW만 사용하고, 계산 탭은 USD/KRW를 보조 환율로 함께 사용한다.

- `vnd_to_krw`는 1 VND당 KRW 값이다.
- VND에서 KRW로 변환할 때는 곱한다.
- KRW에서 VND로 변환할 때는 나눈다.

계산 예:

```text
amount_krw = amount_vnd * vnd_to_krw
amount_vnd = amount_krw / vnd_to_krw
```

계산 탭 UI에는 VND와 USD 환율 상태와 계산용 숫자 환율을 표시한다.

- 상태 성공: `정상`
- 상태 실패: `이상`
- 보조 UI: VND 금액, 현재 환율, 예상 환율을 입력해 KRW 기준 환차익/손을 계산한다.
- USD는 소수점 첫째 자리까지 입력·표시하며 거래 테이블에는 저장하지 않는다.

환율 응답에는 최신 값을 받았는지 알리는 `stale` 플래그가 함께 온다. 외부 API 실패·지연으로 `exchange_rate_logs`의 직전 환율을 대신 돌려준 경우 `stale: true`이며, 계산 탭의 새로고침 아이콘은 이 값을 보고 `갱신 완료`와 `갱신 실패`를 구분한다. `stale`은 표시용이며 거래에 저장하지 않는다.

환율 출처, 고시 기준 시각, 앱 조회 시각, 고시 단위는 저장할 수 있지만 화면에는 표시하지 않는다.

## 8. PWA와 모바일 앱 확장 전략

MVP는 설치 가능한 PWA를 지원한다.

- 앱 셸과 하단 탭 구조를 모바일 앱과 유사하게 유지한다.
- 도메인 로직은 React 컴포넌트 밖으로 분리한다.
- API 응답 타입은 명확하게 정의한다.
- UI 컴포넌트는 기능 단위로 작게 나눈다.
- Web App Manifest는 `standalone` 표시 모드와 기존 앱 아이콘을 사용한다.
- 서비스 워커는 앱 셸과 정적 자산만 캐시하며 `/api/**` 응답은 캐시하지 않는다.
- 온라인에서는 Next.js JavaScript 정적 자산을 네트워크 우선으로 갱신하고, 새 서비스워커 활성화 시 이전 앱 셸 캐시를 제거한 뒤 열린 화면을 한 번 다시 불러온다.
- 로그인 화면과 인증 응답은 캐시하지 않으며, 로그아웃 시 사용자별 앱 셸 캐시를 정리한다.
- 오프라인 신규 소비 입력은 IndexedDB outbox에 원본 입력값만 저장한다.
- Background Sync를 우선 사용하고, 미지원 또는 실패 시 `online` 이벤트와 수동 재시도로 보완한다.
- 동기화 API는 클라이언트 UUID를 거래 ID로 사용해 응답 유실과 중복 재시도에도 한 건만 저장한다.
- 오프라인 대기 항목은 서버 동기화 시점 환율로 VND/KRW 금액을 계산한다.

향후 선택지:

- Capacitor 같은 웹뷰 기반 앱 래핑
- React Native 앱으로 UI 재구현하고 도메인 로직 일부 공유

## 9. 배포 전략

- Vercel에 Next.js 앱을 배포한다.
- Supabase PostgreSQL을 운영 DB로 사용한다.
- 환경 변수는 Vercel 환경 변수로 관리한다.

필수 환경 변수 예:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `APP_ACCESS_PASSWORD`
- `APP_SESSION_SECRET`
- `APP_ACCESS_MAX_AGE_DAYS`
- `OPEN_EXCHANGE_APP_ID`
- `OPEN_EXCHANGE_BASE_URL`
- `ERAPI_EXCHANGE_RATE_URL`
- `EXCHANGE_RATE_TIMEOUT_MS`
- `EXCHANGE_RATE_CACHE_MAX_AGE_HOURS`
- `EXCHANGE_RATE_HEDGE_MS`
- `EXCHANGE_RATE_PROVIDER_PRIORITY`

## 10. 보안 기본 방향

- 운영 배포는 앱 비밀번호와 HttpOnly HMAC 서명 쿠키를 기본 접근 제어로 사용한다.
- 운영에서 비밀번호 또는 세션 비밀키가 누락되면 API는 `503`, 화면은 설정 오류 로그인 화면으로 이동하는 fail-closed 정책을 적용한다.
- 보호되지 않은 API 요청은 HTML 리다이렉트가 아니라 JSON `401`을 반환한다.
- 로그인 실패는 IP별 횟수 제한과 일정한 최소 응답 지연을 적용한다.
- Supabase Data API는 익명·인증 클라이언트가 직접 읽거나 쓸 수 없고 서버 service role만 사용한다.
- Supabase Auth를 도입할 경우 `user_id = auth.uid()` 기반 사용자별 RLS 정책을 새 migration으로 추가한다.
- Vercel Deployment Protection은 필요 시 앱 비밀번호 앞단에 추가할 수 있다.
