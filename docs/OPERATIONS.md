# 개발·운영 관리

## 현재 개발 환경 (2026-11-02)

- 작업 루트: WSL `/home/ryunerho/projects/rhojoon`. Windows의 예전 `C:\Users\ryune\Rhojoonviet\Source`는 2026-11-02에 지웠다. 지우기 전에 남은 내용을 대조했고, 미푸시 커밋·stash 0건, `.env.local`·`.vercel/`·`supabase/.temp/`·`artifacts/`가 WSL 저장소와 같았다.
- 운영 DB 백업: WSL `/home/ryunerho/projects/Backups`(저장소 기준 `../Backups`, 권한 700). Windows `C:\Users\ryune\Rhojoonviet\Backups`에서 옮겼다(파일 3,223개 sha256 일치). 만들기: `node scripts/backup-supabase.mjs ../Backups`.
- 연결과 인증 위치(모두 WSL):

| 대상 | 현재 상태 |
|---|---|
| Git | 원격 `https://github.com/ryunerho/rhojoonviet.git`, 인증은 `gh auth git-credential`, 저장소 `core.autocrlf=input`, `.gitattributes`로 LF 고정 |
| GitHub CLI | `~/.local/bin/gh`, 로그인 정보 `~/.config/gh` |
| Node·npm | `~/.local/node/bin` |
| Vercel CLI | `~/.local/node/bin/vercel`(WSL 전역 설치), 로그인 정보 `~/.local/share/com.vercel.cli`. 저장소 `.vercel/project.json` → `ryunerhos-projects/rhojoonviet` |
| Supabase | 앱은 `.env.local` 키로 연결. CLI는 `npx --yes supabase@2.113.0`, 연결 정보 `supabase/.temp/`(`.env.local` URL과 같은 프로젝트). WSL 로그인 완료(2026-11-02). 로그인이 풀리면 별도 WSL 터미널에서 `npx --yes supabase@2.113.0 login`(Claude Code의 `!` 실행은 TTY가 없어 실패) |

- Windows `C:\Users\ryune\Rhojoonviet` 폴더는 2026-11-02에 통째로 지웠다(저장소 밖 QA 스크립트·과거 인수인계 문서·WorkBuddy 메모 포함, 프로젝트가 참조하지 않음을 확인).
- Windows `PATH`에 남은 예전 Vercel CLI(`C:\Users\ryune\AppData\Local\Programs\nodejs\vercel`)는 WSL 것보다 뒤에 있어 쓰이지 않는다.
- 아래 날짜별 절은 당시 기록이다. 그 안의 `Source`, `C:\...` 경로와 Vercel CLI 58.9.1은 지금 상태가 아니다.

## 현재 복구·공유 안내 (2026-10-02)

- 새 컴퓨터 개발·운영 재개는 [RECOVERY](RECOVERY.md)를 따른다. 아래9월28일 절들은 당시 연결·준비 기록이며 현재 원격/운영 SHA를 다시 조회한다.
- 2026-10-02 조사 시 main/운영 코드35fdc7f, Vercel production READY, Supabase ACTIVE_HEALTHY의 메타데이터를 확인했다. 운영 Node24.x, CI22, lockfile과 SQL8개는 유지된다. GitHub-only 새 clone의 설치/lint/test/build·TypeScript/인증/Origin47/API11/audit가 통과했고 .env.local은 만들지 않았다.
- 사용자가 계정 접근과 필요한 키의 재발급 경로를 확인했다. 원값 조회·재발급·DB 백업/복원 완료로 확대하지 않는다. Vercel Sensitive 변수는 이름/보관 여부만 확인하며 원값을 다시 읽을 수 있다고 가정하지 않는다.
- 이번 공유 범위는 비밀값 없는 복구 문서와 격리 검증 도구의 commit/push다. Git main 자동 배포가 발생하면 앱 런타임 소스·lockfile·런타임 명령의 동일성과 CI/운영 상태를 확인한다. DB/권한/자격증명/운영 설정 변경은 포함하지 않는다.
- HANDOFF의 날짜별 원문을 보존한다. 상세 artifacts/로그/로컬 백업/사용자 데이터는 Git에 올리지 않는다. TASKS의 과거 artifacts 참조는 GitHub에서 없을 수 있는 보관 위치다.

기준일: 2026-09-28. `HANDOFF.md`와 `HANDOFF_2026-09-27.md`는 이전 당시의 기록으로 보존한다. 두 문서의 “운영 연결 미승인”과 “Source에 .env.local 없음”은 아래 준비 작업 이전의 상태다.

## 1. 작업 위치와 사용자 지시

- (2026-09-28 당시) 실제 cwd, Git 루트, 에이전트 작업 기본 폴더: `C:\Users\ryune\Rhojoonviet\Source`. 현재는 맨 위 절을 따른다.
- Source를 직접 사용하는 Local 환경에서 개발과 운영 관리를 이어간다.
- 사용자는 이 폴더에서 운영 연결·배포·DB 변경·commit/push까지 수행할 수 있게 준비하도록 요청했다. 구체적인 후속 변경 요청에 필요한 운영 작업은 이 관리 범위에 포함한다.
- 이 준비 요청만으로 기능 변경, 무관한 배포, 운영 데이터 삭제/덮어쓰기, 비밀번호·키 재발급을 수행하지 않는다. 데이터 변경은 대상과 내용을 정하고 백업 후 실행한다.
- OneDrive 원본은 보존용이다. 이번에는 `.env.local`을 읽어서 복사했으며 원본 내용의 해시가 변하지 않았음을 확인했다.
- 기존 미커밋 인수인계 문서는 보존한다. 과거 백업 manifest와 ZIP은 고쳐서 최신처럼 만들지 않는다.

## 2. 직접 확인한 연결 상태

| 대상 | 확인 결과 |
|---|---|
| Git | `main`, `0fbbe5bbb4b6d515b7a639e3578295c28d7a20ca` |
| origin | `https://github.com/ryunerho/rhojoonviet.git` — private |
| GitHub | `ryunerho` 인증, 작성자 설정, 저장소 push 권한 확인. `git push --dry-run origin HEAD:main` 성공; 실제 ref 변경 없음 |
| 원격 main | `git ls-remote`로 로컬 HEAD와 일치 확인 |
| Vercel | `ryunerhos-projects/rhojoonviet`, `prj_aFR5yxQl34by1iXz3XGyxjiYDpnG` |
| Vercel 로컬 연결 | `.vercel/project.json`, team `team_sEmKHTDPSWyfMHplBrGpvBeN` |
| 운영 배포 | `dpl_HGR3qDfYigUXnooRb5PULXMDqmn2`, production `READY`. Git SHA도 위 HEAD와 일치 |
| 자동 배포 | GitHub `ryunerho/rhojoonviet`, production branch `main`, Git 배포 활성화 |
| Supabase | `mocxybadypyriuiwjaqt`, `rhojoonviet`, `ACTIVE_HEALTHY`, PostgreSQL 17.6 계열 |
| Supabase 로컬 연결 | `supabase/.temp/`에 CLI 연결 정보 생성 |
| migration | 로컬 9개와 운영 migration 이력 9개 모두 일치(2026-10-14 `20261014000000_multi_currency_settings.sql` 추가 적용). 적용/repair/reset 없음 |

확인 시점의 읽기 전용 HEAD 조회: `transactions` 1,043행, `electric_meter_readings` 72행, `exchange_rate_logs` 1,178행. 세 테이블 모두 service role 읽기에 성공했고 anon 접근은 HTTP 401로 차단됐다. 이 행 수는 백업이나 동시점 스냅샷이 아니며 이후 사용에 따라 달라진다. 권한 RPC나 앱 환율 API는 실행하지 않았다.

## 3. 환경변수

- Source `.env.local`은 보존 중인 OneDrive 원본의 기존 로컬 설정을 복사해 복구했다. 원본과 복사본의 일치 및 원본 불변을 확인했다.
- Supabase URL·anon key·service role key는 실제 연결을 확인했다. 값은 채팅·로그·문서에 기록하지 않는다.
- 로컬 `APP_ACCESS_PASSWORD`와 `OPEN_EXCHANGE_APP_ID`는 기존대로 비어 있다. 로컬 개발은 loopback에서만 실행하며 환율은 설정된 ERAPI fallback을 사용할 수 있다. 운영 빌드를 이 로컬 설정으로 실행하면 비밀번호 누락으로 fail-closed가 적용되는 것이 정상이다.
- Vercel Production에는 앱 비밀번호·세션 키 등 12개 설정이 있고 전부 sensitive 유형이다. 이름/존재만 확인했다. 값은 내려받을 수 없으므로 로컬 설정과 Vercel 값이 같다고 가정하지 않는다.
- Vercel link가 자동 생성한 OIDC 전용 `.env.local`은 이번에 복구한 기존 로컬 설정으로 대체했다. OIDC 토큰은 앱 설정에 포함하지 않았다.
- `.env.local`, `.vercel/`, `supabase/.temp/`는 Git에서 제외된다. `supabase/.gitignore`를 추가해 CLI 연결 캐시를 보호했다.
- 암호화 백업 완료 상태는 9월 27일 기록을 따른다. 복호화나 새 백업 암호 입력은 이번 작업에 필요하지 않았다.

## 4. 검증과 개발

현재 Node 24.19.0, npm 11.17.0, Vercel CLI 58.9.1, Supabase CLI 2.113.0. 기존 앱 의존성 및 lockfile은 변경하지 않는다.

Source에서 실행:

```powershell
npm run verify:isolated
```

이 명령은 자식 프로세스에 명시적인 빈 인증값을 넣어 Next.js가 `.env.local`에서 운영 인증값을 다시 가져오지 않게 한다. 환율 제공자 URL은 loopback으로 제한한다. lint와 `npm test`를 차례로 실행하며, `npm test`에 production build·도메인·PWA·인증 설정·API route 검증이 포함된다. 운영 `.env.local`과 호출한 셸은 변경하지 않는다. `npm test`를 직접 실행하면 이 격리가 적용되지 않는다.

빌드 결과도 운영 키가 비어 있는 검증용이다. 실제 로컬 개발은 아래 명령으로 다시 시작하고, Vercel 운영 배포는 Vercel의 환경변수로 빌드한다. 검증용 `.next`를 `--prebuilt`로 운영에 올리지 않는다.

```powershell
npm run dev
```

`dev` 스크립트는 `next dev --hostname 127.0.0.1`로 설정했다. 이 개발 서버는 운영 DB를 사용한다. 앱 환율 조회도 로그 저장/정리를 할 수 있으므로 운영 연결을 사용한다는 점을 알고 실행한다.

2026-09-28 검증: `npm run verify:isolated` 통과(exit 0). lint, 도메인 14개, PWA 구문, production build, 운영 인증 설정 fail-closed, API 검증 11개 및 로그인 경계를 확인했다. 실제 `.env.local`이 있는 상태에서 실행했으며 파일 SHA-256은 실행 전후 동일했다. Next.js 환경변수 로더가 명시적으로 비운 인증값을 덮어쓰지 않는 것도 별도로 확인했다.

첫 `npm test`는 샌드박스에서 Google Fonts 다운로드가 막혀 build 단계에서 실패했으며, 네트워크를 허용한 전체 재실행과 새 격리 명령은 모두 통과했다. Supabase CLI의 최초 offline npx 조회는 registry metadata 캐시가 없어 실패했지만, 온라인에서 고정 버전 `npx --yes supabase@2.113.0 --version` 실행을 확인했다.

## 5. 후속 운영 작업 절차

1. 요청된 단일 task의 변경을 구현하고 현재 UI/UX와 설계 규칙을 유지한다.
2. `npm run verify:isolated`를 통과시킨다. 의존성을 바꾼 경우 운영 의존성 감사도 수행한다.
3. DB 변경이 있으면 아래 백업 조건을 먼저 완료하고 migration 및 dry-run 결과를 검토한다. DB 비밀번호가 필요하면 로컬 보안 입력을 사용한다.
4. 커밋할 파일을 명시적으로 확인한다. 비밀정보와 연결 캐시는 제외하며 기존 미커밋 문서를 임의로 되돌리지 않는다.
5. `main` push를 운영 배포와 연결된 작업으로 취급한다. 자동 배포를 사용하면 동일 SHA에 `vercel --prod`를 중복 실행하지 않는다. CLI 배포가 필요한 경우 확인된 연결 대상과 SHA를 사용한다.
6. 배포 완료 상태, 운영 SHA 및 해당 변경의 동작을 확인한다. 문서·검증 기록에도 결과를 남긴다.

프로젝트 조회와 migration 이력 확인 명령:

```powershell
vercel project inspect rhojoonviet --scope ryunerhos-projects
vercel inspect rhojoonviet.vercel.app --scope ryunerhos-projects
npx --yes supabase@2.113.0 migration list
```

Supabase CLI 2.113.0은 기존 npm cache에서 실행했고 전역 PATH에는 없다. `npx` 명령은 위 버전을 고정해서 사용한다. migration 이력 조회는 CLI의 임시 로그인 역할을 초기화한 뒤 성공했다. 별도 PostgreSQL 비밀번호를 전달받거나 재설정하지 않았다.

## 6. 남은 백업·복원 항목

- 전체 PostgreSQL 일관 스냅샷과 격리 DB 복원 검증은 여전히 미완료다. 현재 PATH에는 `pg_dump`/`pg_restore`/`psql` 및 Docker가 없으며, 실제 DB 변경 전 백업 도구를 준비하고 복원 가능한 백업을 확보한다.
- 기존 3테이블 JSON 스크립트와 Excel은 전체 스냅샷을 대체하지 않는다. 지금 확인한 행 수나 migration 이력도 백업 완료 증거가 아니다.
- 기기별 outbox, 외부 사본 재읽기·복호화, 실제 새 PC/iPhone 확인은 여전히 남아 있다. 이번 연결 준비가 포맷 준비 완료를 의미하지 않는다.

공식 절차 참고: [Vercel 프로젝트 연결](https://vercel.com/docs/cli/link), [Vercel 환경변수](https://vercel.com/docs/cli/env), [Supabase CLI 연결](https://supabase.com/docs/reference/cli/supabase-link), [Supabase DB dump](https://supabase.com/docs/reference/cli/supabase-db-dump).

## 7. 후속 개발·운영 결과 (2026-09-28)

위 2절의 연결 표와 4절의 준비 결과는 Task 15 시점의 기록이다. 이후 요청된 작업의 최신 상태는 아래와 같다.

- Task 16 저장 완료 팝업 변경: `95bc49a84885904b1c643d6e714298ea02ea5c20` 커밋·push 및 운영 배포 완료. lint/test/build와 모의 API 브라우저 검증은 통과했으나 GitHub CI의 운영 의존성 감사에서 기존 Next.js·sharp 취약점이 발견됐다.
- Task 17 보안 보완: 당시 `main` 및 운영 배포 커밋은 `6d2fbc0828b170ce50282d506b53f33114fe447a`였다. Next.js·eslint-config-next 16.3.6, sharp 0.35.5, 개발 도구 js-yaml 4.3.2로 갱신했다.
- `npm audit --omit=dev`와 `npm audit` 모두 취약점 0건. 최종 `npm run verify:isolated`, 모의 API 모바일·데스크톱 팝업 및 앱 아이콘 PNG 검증 통과. 아이콘의 초기 네트워크 제한 오류는 네트워크 허용 후 동일 검사로 해소했다.
- [GitHub Quality 실행 36373311479](https://github.com/ryunerho/rhojoonviet/actions/runs/36373311479)의 lint·test/build·운영 의존성 감사 모두 성공했다.
- Vercel 자동 배포 `dpl_D2FFZjpkJ8PdGhYrC8xH7iAKX5pw`는 production `READY`이며 `rhojoonviet.vercel.app` 별칭과 위 보안 보완 SHA가 일치한다. 운영 페이지 HTTP 200과 `/icon-192.png`의 HTTP 200·PNG 형식·192×192 크기도 확인했다. CLI 중복 배포는 수행하지 않았다.
- 기존 미커밋 인수인계 문서와 로컬 검증 설정은 계속 미커밋 상태로 보존했다. OneDrive 원본·운영 DB·키·백업은 변경하지 않았다.

## 8. 전기 동일 날짜 확인·Enter 저장 운영 반영 (2026-09-28)

- 현재 `main`과 운영 배포 커밋은 `1b57508519cc9f60ceafc11146522c53cb2c8bd4`이다. 같은 날짜 기존 기록은 서버 확인 응답과 기존·새 수치 팝업을 거쳐 저장하며 History 수정 입력의 Enter 저장을 지원한다.
- 기존 id·수치를 확인 요청에 담고 재조회해 변경·삭제를 처리한다. API 조회와 RPC 사이 동시 요청의 원자적 확인 한계는 `docs/DECISIONS.md` D-021에 기록했다. 기존 DB 함수·스키마·권한은 변경하지 않았다.
- `npm run verify:isolated`(lint, 도메인 16개, build, 인증 경계, API 11개), 모의 API 모바일·데스크톱 브라우저 검증 통과. 취소·Escape·과거월·기존값 재확인·실패 후 재시도·Enter·IME·연속 제출을 확인했다. 실제 운영 데이터로 저장·수정하는 검증은 수행하지 않았다.
- [GitHub Quality 실행 36374473494](https://github.com/ryunerho/rhojoonviet/actions/runs/36374473494)는 lint·test/build·운영 의존성 감사 모두 성공했다.
- Vercel 자동 배포 `dpl_Fi8dvGPeV4VRmRcrVzMBTqzW3kt7`는 production `READY`, 운영 도메인 별칭과 위 SHA 일치. 운영 페이지 HTTP 200 및 비인증 전기 API HTTP 401을 확인했다.
- 이번 변경 9개 파일만 커밋했다. 기존 미커밋 인수인계·로컬 설정은 보존했고 OneDrive 원본·운영 데이터·비밀키는 변경하지 않았다.
