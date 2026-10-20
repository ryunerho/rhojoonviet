# 새 컴퓨터에서 GitHub로 개발·운영 관리 재개

기준: 2026-10-02. 이 문서는 비밀값 없는 복구 안내다. 앱 코드·lockfile·migration은 GitHub에 있고, 환경변수와 운영 데이터는 외부 서비스 및 별도 안전 보관 위치에서 관리한다. 계정 접근과 필요한 키의 재발급 경로는 사용자가 확인했다. 실제 비밀값 조회·재발급·DB 백업/복원·운영 설정 변경을 수행한 기록은 아니다.

## 1. 복구 가능한 범위

| 대상 | GitHub만 남았을 때 |
|---|---|
| 앱 코드, 의존성, 테스트, 빌드 | clone과 설치 후 재현 가능 |
| DB 스키마·RPC·RLS 정의 | supabase/migrations의 SQL9개와 DATABASE_SCHEMA에 있음. 사용자 행 데이터의 백업은 아님 |
| 현재 관리 지침과 격리 검증 | 이 문서, OPERATIONS, AGENTS, README, verify:isolated를 함께 읽음 |
| 기존 운영 서비스 | GitHub/Vercel/Supabase 계정·MFA와 기존 프로젝트 접근이 별도로 필요 |
| 고장난 PC의 미동기화 입력·미저장 초안 | 다른 사본이나 서버 저장 성공이 없으면 GitHub에서 복구할 수 없음 |
| 과거 QA 상세 자료·로컬 백업 | Git에 포함하지 않음. 같은 PC의 Backups 폴더도 전체 로컬 소실 시 함께 잃음 |

날짜가 있는 HANDOFF 문서와 TASKS의 과거 검증/승인 기록은 당시 상태다. 최신 원격 main·운영 SHA·CI와 현재 요청의 승인 범위를 확인한다. 로컬 경로 예시는 새 PC의 실제 checkout 경로로 바꾼다.

## 2. 코드와 개발 검증 재현

Git와 Node/npm을 설치한다. GitHub Quality CI는 Node22, Vercel 프로젝트는 Node24.x이다. 로컬 검증 기준은 CI와 같은 Node22 계열로 삼고, 2026-10-19 이 PC 실측은 Node22.22.2/npm10.9.7이었다. 설치된 Next16.3.8의 최소 Node 버전은20.9.0이다. 잠금 파일을 유지하며 임의의 의존성 업데이트로 복구하지 않는다.

private 저장소에 접근할 수 있는 계정으로 아래 명령을 실행한다. 초기 검증에는 .env.local이나 운영 비밀값이 필요하지 않다.

```powershell
git clone https://github.com/ryunerho/rhojoonviet.git
cd rhojoonviet
git branch --show-current
git rev-parse HEAD
npm ci
npm run verify:isolated
npm audit --omit=dev
```

verify:isolated는 자식 프로세스에서 .env.example의 모든 앱 설정과 관리 인증 변수를 명시적으로 비우고 외부 환율 제공자를 loopback으로 제한한다. Next.js가 .env.local의 운영 키를 다시 채우지 못하게 하며 원본 파일이나 부모 환경은 바꾸지 않는다. lint와 npm test를 실행하고, npm test에는 domain/SW/build·TypeScript/인증 설정/Origin/API 검사가 포함된다. 실패하면 그 단계에서 멈춘다. npm을 통해 실행해야 한다.

개발 서버가 필요하면 명시적으로 loopback에 바인딩한다.

```powershell
npm run dev -- --hostname 127.0.0.1
```

DB 설정이 없으면 실제 데이터 조회/저장은 제한된다. 운영 비밀번호가 없는 production 실행이 접근을 거부하는 것은 정상적인 fail-closed 동작이다. npm registry와 Google Fonts 다운로드를 위한 인터넷 접근은 빌드에 필요하다. 실제 npm ci/검증/감사의 결과를 확인하고 설치 스크립트 승인·보안 정책을 임의로 변경하지 않는다.

## 3. 기존 외부 서비스 다시 연결

| 서비스 | 기존 대상 | 새 PC에서 필요한 것 |
|---|---|---|
| GitHub | ryunerho/rhojoonviet, private, main | 사용자 계정과 PC 밖 MFA/복구수단, clone/push 권한 |
| Vercel | ryunerhos-projects/rhojoonviet | 같은 팀·기존 프로젝트 접근. Git main 자동 배포와 Production 환경은 서비스에 남아 있음 |
| Supabase | rhojoonviet, project ref mocxybadypyriuiwjaqt | 프로젝트 소유 계정·MFA. API 키와 CLI/DB 관리 자격은 필요한 작업에 맞춰 별도 설정 |
| 앱 로그인 | APP_ACCESS_PASSWORD/APP_SESSION_SECRET | 비밀번호 또는 승인된 재설정 절차, 별도 비밀 보관 위치 |
| Open Exchange Rates | OPEN_EXCHANGE_APP_ID를 사용하는 우선 제공자 | 해당 계정/키. 코드에는 공개 ERAPI fallback도 있음 |
| 운영 주소 | https://rhojoonviet.vercel.app/ | 기존 Vercel 프로젝트 접근. 사용자 도메인/DNS를 새로 추가하는 절차는 이 문서의 범위 밖 |

.vercel/project.json과 supabase/.temp는 연결 후 재생성할 로컬 메타데이터이며 Git에 넣지 않는다. supabase/.gitignore가 CLI 캐시를 제외한다. CLI 로그인 토큰, DB 비밀번호, Git 인증정보를 문서에 적거나 commit하지 않는다.

PC 소실만으로 기존 운영 DB를 빈 프로젝트로 교체하거나 초기 migration을 다시 적용하지 않는다. 기존 Supabase 프로젝트가 살아 있으면 그 데이터를 계속 사용한다. 새로운 DB 생성/복원/migration/권한 변경은 대상·백업·별도 승인과 검증이 필요한 작업이다.

## 4. 변수 이름과 보관 위치

실제 값은 .env.local 또는 승인된 비밀 보관소와 Vercel Environment Variables에만 둔다. .env.example에는 변수 이름과 공개 기본 설정만 있다. 운영의 실제값, 사용자 데이터, 로그, 백업 파일은 Git에 넣지 않는다.

| 이름 | 필요성·역할 | 보관/복구 위치 |
|---|---|---|
| NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY | 서버 DB API 사용에 필수 | Supabase 프로젝트 및 별도 안전 보관소, Vercel |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | 예시에 포함됨. 현재 앱 서버는 service role 경로를 사용 | Supabase 프로젝트 정보/안전 보관소, Vercel |
| APP_ACCESS_PASSWORD, APP_SESSION_SECRET | production 접근 제어 필수. SESSION_SECRET은 Excel preview 서명에도 사용 | 별도 안전 보관소, Vercel |
| APP_ACCESS_MAX_AGE_DAYS | 세션 유지 정책, 코드 기본값 있음 | 정책 기록, Vercel |
| OPEN_EXCHANGE_APP_ID | 해당 환율 제공자 사용 시 필요 | 제공자 계정/안전 보관소, Vercel |
| OPEN_EXCHANGE_BASE_URL, ERAPI_EXCHANGE_RATE_URL | 환율 endpoint, 공개 기본값 있음 | .env.example/코드, Vercel |
| EXCHANGE_RATE_TIMEOUT_MS, EXCHANGE_RATE_CACHE_MAX_AGE_HOURS, EXCHANGE_RATE_HEDGE_MS, EXCHANGE_RATE_PROVIDER_PRIORITY | 선택 정책, 코드 기본값 있음 | .env.example/코드, Vercel |
| EXCHANGE_RATE_LOG_RETENTION_DAYS | 선택 정책, 코드 기본값 있음 | .env.example/코드. 2026-10-02 Production 목록에서는 미설정 |

`EXCHANGE_RATE_REFRESH_MIN_AGE_MINUTES`(캐시 재사용 시간)는 2026-10-20에 제거했다. 이 앱은 화면을 열 때마다 최신 환율을 조회하고, 저장된 값은 조회 실패·`EXCHANGE_RATE_HEDGE_MS` 초과 시의 폴백으로만 사용한다.

2026-10-02 Production에는 앞의12개가 모두 Sensitive로 보관돼 있었다. 저장된 Secret의 원값을 관리자 화면/CLI에서 다시 열람할 수 없으므로 Vercel에서 같은 .env 파일을 다운로드할 수 있다고 가정하지 않는다. 기존 배포와 기존 프로젝트의 새 Git 배포는 저장된 값을 계속 사용할 수 있다. [Vercel Sensitive 공식 안내](https://vercel.com/docs/environment-variables/sensitive-environment-variables)

사용자가 계정 접근·키 재발급 경로를 확인했어도 기존값의 별도 사본, 암호화 보관본의 복호화 수단과 PC 밖 MFA 복구 가능성은 별개다. 현재값을 유지하며 관리할 수 있는 범위를 먼저 확인한다.

## 5. 재설정이 필요한 경우의 순서

이 절차는 승인된 재설정 작업을 위한 안내이며 문서 반영만으로 실행하지 않는다.

1. 계정/MFA 접근을 회복하고 기존 프로젝트와 운영 URL을 확인한다. 안전 보관소의 기존값이 있는지 사용자가 확인한다.
2. 없는 자격만 목록으로 만들고 대상 서비스·사용 환경·영향을 정한 뒤 재발급/환경변수 적용 승인을 확인한다. 실제 값을 채팅·문서·Git에 전달하지 않는다.
3. DB API 연결이 필요한 경우 Supabase URL과 서버 전용 service role 자격을 안전한 입력 방식으로 준비한다. CLI 로그인과 DB 비밀번호는 별도의 관리 자격이며 앱의 데이터 접근 정책/RLS를 바꾸지 않는다.
4. 앱 접근 제어를 설정할 때 APP_ACCESS_PASSWORD와 APP_SESSION_SECRET을 함께 준비한다. 비밀번호를 쓰는 환경에 세션 비밀키도 필요하다. SESSION_SECRET 변경은 기존 쿠키와 진행 중 Excel preview 서명을 무효화할 수 있어 사용자와 적용 시점을 정한다.
5. OPEN_EXCHANGE_APP_ID 등 필요한 제공자 자격과 정책 설정을 확인하고 해당 환경에만 적용한다. 로컬/Preview/Production을 같은 설정이라고 가정하지 않는다.
6. 코드 검증은 verify:isolated로 수행한다. 환경 적용·운영 배포가 필요한 작업은 별도 승인한 방식으로 반영하고 로그인/기존 데이터 접근을 확인한다. 확인 전에 기존 자격을 무조건 폐기하거나 재발급을 반복하지 않는다. 기존 Git 자동 배포를 사용하는 경우 같은 SHA를 CLI로 중복 배포하지 않는다.

## 6. 사용자 데이터와 백업 경계

저장 완료된 소비는 Supabase transactions, 전기 기록은 electric_meter_readings, 환율 로그는 exchange_rate_logs에 있다. PC 파일 소실 자체로 이 클라우드 데이터를 삭제하지 않는다. SQL9개는 스키마와 RPC/RLS의 정의이며 행 데이터 복원본이 아니다.

오프라인 소비는 각 브라우저 IndexedDB의 rhojoonviet-pwa/transaction-outbox에만 대기할 수 있다. 서버가 saved/already_saved를 확인해야 해당 기기에서 제거된다. PC 폐기 전에 온라인 동기화 상태를 확인하며, 대기열을 임의로 삭제·초기화하지 않는다. 이미 PC 브라우저 자료가 소실됐고 서버에 저장되지 않은 항목은 GitHub에서 복구할 수 없다. 살아 있는 다른 기기의 대기열은 그 기기에 따로 남는다. 입력 중인 React 초안도 서버 백업이 아니다.

앱 셸 Cache Storage, 설치 안내 localStorage, 로그인 쿠키와 메모리 조회 캐시는 데이터 백업을 대신하지 않는다. 다운로드한 Excel은 거래 교환 형식이며 전체 DB·전기·환율·권한의 복원본이 아니다. scripts/backup-supabase.mjs도3개 테이블 JSON을 내보내는 도구이며 전체 PostgreSQL 복원 검증을 완료한 것으로 볼 수 없다.

운영 DB 백업/보존 기간/PITR와 PC 밖 독립 사본·격리 복원 검증은 별도 작업이다. 이 문서 반영에서 백업을 생성하거나 운영 DB를 복원하지 않는다. [Supabase 백업 안내](https://supabase.com/docs/guides/platform/backups)

## 7. 재개 완료 확인

- 원격 commit과 현재 운영 SHA, CI 결과가 확인되는가.
- npm ci, verify:isolated, audit 결과의 통과/실패/미실행이 구분되는가.
- 계정 접근과 실제 필요한 비밀값의 안전한 복구 수단이 있는가.
- 기존 DB를 계속 쓰며 미동기화 대기열/초안을 잃지 않았는가.
- 아직 하지 않은 DB 백업/복원/키 변경/실기기 검사를 완료로 표시하지 않았는가.

2026-10-02 GitHub-only 조사에서는 운영 코드35fdc7f의 새 clone, 빈 npm cache, Node24.19/npm11.17에서 npm ci/lint/npm test/build·TypeScript/auth/Origin47/API11/audit가 통과했다. .env.local과 당시 로컬 전용 도구/문서를 복사하지 않았다. 새 OS 설치/MFA 복구/실제 DB migration 적용·백업 복원/실제 iPhone 검사는 미실행이었다. 과거 상세 로그·QA 자료는 로컬/별도 외부 보관물이며 GitHub에 있다고 주장하지 않는다.
