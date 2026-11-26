# 데이터베이스 스키마

> 2026-10-14 현재 구현 부록이 초기 VND 전용 MVP 규칙을 통화와 전기 단가 범위에서 대체한다. 아래 설계 설명은 당시 기준을 보존하고, 현재 스키마 차이는 문서 끝의 부록을 따른다.

## 1. 기본 원칙

- DB는 Supabase PostgreSQL을 사용한다.
- MVP는 개인 단일 사용자 기준이다.
- 향후 Supabase Auth 확장을 위해 주요 테이블에 `user_id` nullable 컬럼을 둔다.
- 금액 계산의 기준 통화는 VND이다.
- KRW 금액은 저장 시점의 환율로 계산해 함께 저장한다.
- 과거 거래는 이후 환율 변경으로 자동 재계산하지 않는다.
- 원격 Supabase 변경은 `supabase/migrations/`의 모든 파일을 시간순으로 검토하고, 데이터 백업과 dry-run 뒤에 적용한다.

## 2. MVP 포함 테이블

MVP 스키마에는 다음 테이블을 포함한다.

- `transactions`
- `electric_meter_readings`
- `exchange_rate_logs`

`app_settings`, `import_jobs`, soft delete, 가족 공유 테이블은 MVP에서 생략한다.

## 3. 공통 허용값

### 카테고리

- `식비`
- `생활`
- `유흥`
- `깨비`
- `주거`
- `기타`

### 통화

- `VND`
- `KRW`

### 환율 상태

- `정상`
- `이상`

## 4. `transactions`

달력 탭에서 입력한 소비 내역을 저장한다. 사용자가 입력한 원본 금액과 저장 시점 환산 결과를 함께 보존한다.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | `uuid primary key default gen_random_uuid()` | 거래 ID |
| `user_id` | `uuid null` | 향후 Auth 확장용 |
| `spent_date` | `date not null` | 소비일자 |
| `category` | `text not null` | 카테고리 |
| `amount_vnd` | `numeric(18,0) not null` | 저장 기준 VND 금액 |
| `amount_krw` | `numeric(18,0) not null` | 저장 시점 환율로 계산된 KRW 금액 |
| `input_currency` | `text not null` | 사용자가 직접 입력한 통화 |
| `input_amount` | `numeric(18,0) not null` | 사용자가 직접 입력한 원본 금액 |
| `vnd_to_krw` | `numeric(18,8) not null` | 저장 당시 1 VND당 KRW |
| `exchange_rate_status` | `text not null` | 저장 당시 환율 refresh 상태 |
| `memo` | `text null` | 선택 메모 |
| `created_at` | `timestamptz not null default now()` | 생성 시각 |
| `updated_at` | `timestamptz not null default now()` | 수정 시각 |

제약:

- `category in ('식비','생활','유흥','깨비','주거','기타')`
- `input_currency in ('VND','KRW')`
- `exchange_rate_status in ('정상','이상')`
- `amount_vnd > 0`
- `amount_krw > 0`
- `input_amount > 0`
- `vnd_to_krw > 0`

인덱스:

```sql
create index transactions_spent_date_idx on public.transactions (spent_date);
create index transactions_category_spent_date_idx on public.transactions (category, spent_date);
create index transactions_user_spent_date_idx on public.transactions (user_id, spent_date);
```

조회 적합성:

- 날짜별 조회: `spent_date`
- 월별 조회: `spent_date` 범위 조건
- 카테고리별 분석: `(category, spent_date)`
- 향후 로그인 사용자별 조회: `(user_id, spent_date)`

## 5. `electric_meter_readings`

전기 탭의 계량기 입력값을 저장한다. 일평균금액과 누적금액은 저장하지 않고 조회 시 계산한다.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | `uuid primary key default gen_random_uuid()` | 계량기 기록 ID |
| `user_id` | `uuid null` | 향후 Auth 확장용 |
| `reading_date` | `date not null` | 입력 일자 |
| `meter_value` | `numeric(18,2) not null` | 계량기 수치 |
| `rate_vnd_per_unit` | `numeric(18,0) not null default 4400` | 계산 당시 전기 단가 |
| `vnd_to_krw` | `numeric(18,8) not null` | 표시 환산용 저장 당시 환율 |
| `created_at` | `timestamptz not null default now()` | 생성 시각 |
| `updated_at` | `timestamptz not null default now()` | 수정 시각 |

제약:

- `meter_value >= 0`
- `rate_vnd_per_unit > 0`
- `vnd_to_krw > 0`

인덱스:

```sql
create index electric_meter_readings_date_idx on public.electric_meter_readings (reading_date);
create index electric_meter_readings_user_date_idx on public.electric_meter_readings (user_id, reading_date);
create unique index electric_meter_readings_user_date_unique_idx
  on public.electric_meter_readings (
    coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid),
    reading_date
  );
```

계산 정책:

- 월 기준값 `a`: 해당 월의 첫 `reading_date` 행
- 현재값 `b`: 선택 월의 최신 `reading_date` 행
- 월 사용량: `b - a`
- 월 사용금액: `(b - a) * rate_vnd_per_unit`
- history 일평균금액: `((현재 meter_value - 이전 meter_value) * rate_vnd_per_unit) / (현재 reading_date - 이전 reading_date)`
- history 누적금액: `(현재 meter_value - 월 첫 meter_value) * rate_vnd_per_unit`
- history 일평균금액 계산 시 두 입력일 사이 일수가 0이면 0으로 나누지 않도록 안전하게 처리한다.
- 같은 날짜 중복 입력은 사용자 확인 후 unique index를 기준으로 update 처리한다. API에서 기존 id·수치를 확인하며 기존 DB 함수와 인접 날짜 수치 검증은 유지한다.

## 6. `exchange_rate_logs`

VND/KRW 환율 조회 결과를 저장한다. 계산 탭 화면에는 VND와 USD의 `정상`/`이상` 상태와 계산용 숫자 환율을 표시하지만, 거래 저장 환율은 VND/KRW만 사용한다. 로그는 디버깅과 과거 계산 재현성을 위해 보존한다.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | `uuid primary key default gen_random_uuid()` | 환율 로그 ID |
| `vnd_to_krw` | `numeric(18,8) not null` | 1 VND당 KRW |
| `status` | `text not null` | `정상` 또는 `이상` |
| `usd_to_krw` | `numeric(18,8) null` | 계산 탭 fallback용 1 USD당 KRW |
| `usd_status` | `text not null default '이상'` | USD 환율 상태 |
| `source` | `text null` | 환율 제공자 |
| `published_at` | `timestamptz null` | 고시 시각 |
| `fetched_at` | `timestamptz not null default now()` | 앱 조회 시각 |
| `error_message` | `text null` | 실패 원인, 화면에는 미표시 |
| `created_at` | `timestamptz not null default now()` | 생성 시각 |

제약:

- `vnd_to_krw > 0`
- `status in ('정상','이상')`
- `usd_to_krw is null or usd_to_krw > 0`
- `usd_status in ('정상','이상')`

인덱스:

```sql
create index exchange_rate_logs_fetched_at_idx on public.exchange_rate_logs (fetched_at desc);
create index exchange_rate_logs_status_fetched_at_idx on public.exchange_rate_logs (status, fetched_at desc);
```

UI 표시 정책:

- 표시 가능: `status`, 계산용 숫자 환율, 환차익/손 보조 계산 결과
- 미표시: `source`, `published_at`, `fetched_at`, `error_message`

## 7. Excel 다운로드/업로드 적합성

MVP 기본 Excel 컬럼:

```text
spent_date
category
amount_vnd
amount_krw
input_currency
input_amount
vnd_to_krw
exchange_rate_status
memo
```

검증 규칙:

- `spent_date`는 날짜 형식이어야 한다.
- `category`는 허용된 6개 값 중 하나여야 한다.
- `amount_vnd`, `amount_krw`, `input_amount`는 0보다 큰 정수여야 한다.
- `input_currency`는 `VND` 또는 `KRW`여야 한다.
- `vnd_to_krw`는 0보다 큰 숫자이며 소수 8자리 이하여야 한다.
- `exchange_rate_status`는 `정상` 또는 `이상`이어야 한다.
- 업로드 파일의 모든 소비일자는 지정 기간 안에 있어야 한다.

정합성 정책:

- `input_currency = VND`이면 `input_amount = amount_vnd`여야 한다.
- `input_currency = KRW`이면 `input_amount = amount_krw`여야 한다.
- 원본 금액과 `vnd_to_krw`의 환산 결과가 반대 통화 저장 금액과 일치해야 한다.
- preview 서명 토큰의 파일 해시·범위·기존 행 수가 commit 시점과 일치해야 한다.
- 별도 `import_jobs` 테이블은 현재 사용하지 않는다.

## 8. RLS와 Auth

운영 데이터는 서버 API를 통해서만 접근한다.

- `transactions`, `electric_meter_readings`, `exchange_rate_logs`는 RLS를 활성화한다.
- `PUBLIC`, `anon`, `authenticated`의 테이블·시퀀스·함수 권한은 제거한다.
- 서버 API만 `service_role`로 조회·생성·수정·삭제한다.
- 새 public 객체도 기본 권한이 익명 역할에 자동 부여되지 않도록 default privileges를 제한한다.
- 향후 Supabase Auth 도입 시 `user_id = auth.uid()` 기준 정책을 새 migration으로 추가한다.

향후 RLS 방향:

- `user_id = auth.uid()`인 행만 조회 가능
- `user_id = auth.uid()`인 행만 생성/수정/삭제 가능
- 서버 API에서 로그인 사용자의 `user_id`를 자동 주입

## 9. 나중에 추가할 수 있는 테이블

### `app_settings`

MVP에서는 생략한다. 전기 단가, 기본 통화, 접근 제어, 사용자 설정을 화면에서 바꾸게 될 때 추가한다.

후보 컬럼:

- `key text primary key`
- `value jsonb not null`
- `updated_at timestamptz not null default now()`

### `import_jobs`

MVP 첫 DB 스키마에서는 생략한다. Excel 업로드 구현 시 미리보기/반영 기록이 필요하면 추가한다.

후보 컬럼:

- `id uuid primary key default gen_random_uuid()`
- `user_id uuid null`
- `target_from date not null`
- `target_to date not null`
- `mode text not null default 'replace_period'`
- `status text not null`
- `file_name text null`
- `rows_total integer not null default 0`
- `rows_valid integer not null default 0`
- `rows_invalid integer not null default 0`
- `created_at timestamptz not null default now()`

## 10. 마이그레이션 파일

현재 스키마와 보안 정책은 다음 migration에 구현되어 있다.

```text
supabase/migrations/20260511000000_initial_schema.sql
supabase/migrations/20260511001000_replace_transactions_rpc.sql
supabase/migrations/20260512000000_update_transaction_categories.sql
supabase/migrations/20260811000000_lock_down_public_data.sql
supabase/migrations/20260811001000_harden_transaction_import.sql
supabase/migrations/20260811002000_add_usd_exchange_rate_cache.sql
supabase/migrations/20260811003000_atomic_electric_readings.sql
supabase/migrations/20260811004000_keep_legacy_import_compatible.sql
supabase/migrations/20261014000000_multi_currency_settings.sql
supabase/migrations/20261126000000_account_balance.sql
```

## 11. 현재 다중 통화·설정 확장 (2026-10-14)

새 migration은 기존 거래 금액을 다시 계산하거나 수정하지 않는다. `input_amount`는 통화별 최대 4자리 소수 입력을 위해 `numeric(22,4)`가 되며, `input_to_krw numeric(18,8)`에 저장 시점 환율을 보존한다. 표준 통화 코드는 대문자 ISO 형식이며 KPW는 제외한다. VND와 KRW 호환 금액 및 기존 환율 필드는 계속 유지한다.

`exchange_rate_logs.rates_to_krw`는 API가 제공한 통화별 KRW 환율 스냅샷을 JSONB로 저장한다. `app_settings`는 단일 행으로 `selected_currency`, `electricity_rate_amount numeric(22,4)`, `electricity_rate_currency`, `electricity_rate_to_krw`를 저장한다. 이 테이블은 RLS를 켜고 클라이언트 권한을 회수하며 서버 service role만 접근한다.

전기 기록은 `rate_amount_per_unit numeric(22,4)`, `rate_currency`, `rate_to_krw`에 저장 시점 단가·통화·환율을 보존한다. 기존 행의 새 스냅샷 열은 null로 남고, 계산 시 기존 VND 단가와 환율을 사용한다. `upsert_electric_reading_multi_currency`는 수치 순서 검증과 기록 저장을 한 트랜잭션에서 수행한다. Excel 교체 함수는 선택 통화와 기간 범위만 원자적으로 바꾼다.

## 12. 계좌 잔고 (2026-11-26, Task 106)

`20261126000000_account_balance.sql`. 규칙은 `DECISIONS.md` D-030.

- `account_balance`: 단일 행(`id boolean = true`). `base_amount_vnd numeric(22,0) >= 0`, `base_set_at timestamptz`(금액수정 시각, DB `now()`), `updated_at`.
- `account_deposits`: 입금 1건당 1행. `amount_vnd numeric(22,0) > 0`, `created_at`.
- `transactions.excluded_from_balance boolean default false`: Excel 업로드(`replace_transactions`)로 넣은 행은 `true`.
- `get_account_balance()`: `base + 기준 시각 뒤 입금 합 − 기준 시각 뒤 created_at 거래 중 category <> '기타' and not excluded_from_balance의 amount_vnd 합`. 기준 행이 없으면 0행.
- `set_account_balance(p_amount_vnd)`: 기준 잔고 upsert, 기준 시각 = `now()`.
- 두 테이블 RLS on, `public`·`anon`·`authenticated` 권한 회수, 함수 2개도 service role만 실행.
