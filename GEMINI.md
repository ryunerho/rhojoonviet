# GEMINI.md — rhojoonviet

> AGY 전용 복제본(`CLAUDE.md` 기준). `AGENTS.md`의 안내에도 `CLAUDE.md`를 중복 읽지 않는다.

베트남 생활비를 기록·분석하는 개인용 모바일 우선 가계부 (단일 사용자).
Next.js 16 (App Router) · TypeScript · React 19 · Tailwind 4 · Supabase · Vercel(`sin1`).
운영: https://rhojoonviet.vercel.app
작업 위치: macOS `/Users/ryan/projects/rhojoon`. 백업: `~/backups`. 도구(Node·npm·gh·Vercel CLI)는 이 Mac 설치본을 쓴다(Vercel CLI는 npm 전역 `~/.npm-global/bin/vercel`).

## 0. 이 파일의 지위

- **이 파일이 현재 규칙의 기준이다.** `docs/HANDOFF*.md`, `docs/TASKS_ARCHIVE.md`(담긴 범위는 그 파일 첫 줄 제목 참고), `docs/TASKS.md`의 지난 항목은 과거 기록이다. 배경을 알아야 할 때만 참고한다. 예외: 현재 인수인계서는 `HANDOVER.md`뿐이다(아래 0-1).

### 0-1. 인수인계서

- **현재 인수인계서 위치: `HANDOVER.md`** (프로젝트 루트, 로컬 전용, `.gitignore` 대상, 커밋하지 않는다).
- 인수인계서 작성·갱신은 **`/handover` 스킬**로만 한다. 스킬이 실제 파일·`git status`·`git diff`를 확인해 `HANDOVER.md`를 쓴다. 손으로 다른 인수인계 파일을 만들지 않는다.
- 사용자가 "인수인계서 읽어", "인수인계", "다음 작업 정리" 등을 말하면 **반드시 `HANDOVER.md`를 먼저 읽고**, 다음 작업을 정리해서 답한다. `docs/HANDOFF*.md`는 과거 기록이므로 읽지 않는다.
- 정리할 때는 `HANDOVER.md`에 적힌 순서와 승인 필요 표시를 그대로 따른다. 파일 내용이 `git log`·`docs/TASKS.md`와 어긋나 보이면 어긋난 사실을 함께 알린다.
- `/handover`를 다시 실행하면 `HANDOVER.md`를 현재 상태 기준으로 덮어쓴다. 날짜별 사본이나 다른 이름의 파일을 만들지 않는다.
- 다른 문서가 이 파일과 다르면 이 파일을 따른다. 단, `docs/DECISIONS.md`의 확정 결정(D-xxx)과 다르면 **멈추고 사용자에게 확인**한다.
- 이 파일 내용이 코드 실제 상태와 다르면 그 사실을 사용자에게 알리고 이 파일 갱신을 제안한다.
- 규칙이 바뀌면 이 파일을 고친다. 날짜별 이력은 여기에 쌓지 않는다.

## 1. 승인 경계

다음은 **매번 사용자 명시 승인 후에만** 한다. 이전 승인은 다음 작업의 근거가 아니다.

- 커밋, push (**`main` push = 운영 자동 배포**), 배포
- 운영 DB 쓰기·migration·데이터 삭제/덮어쓰기
- 의존성 추가·버전 변경, 비밀값·환경변수 변경

사용자가 `/commit`을 입력하면 그 실행의 커밋·`main` push·자동 배포 확인에 대한 명시 승인으로 본다(DB·의존성·비밀값 변경은 포함하지 않는다). `/ship`은 승인으로 보지 않는다.

승인 없이 해도 되는 것: 코드 읽기, 로컬 수정(미커밋), `npm run verify:isolated`, 읽기 전용 조회(`gh run list`, `vercel ls`/`inspect`, `supabase migration list`/`db advisors --linked`, 운영 URL에 GET 요청).

금지:
- 같은 SHA를 `vercel --prod`로 중복 배포
- `.env.local`, `artifacts/`, `~/backups/`, 로그, 사용자 데이터 커밋
- 요청하지 않은 기능 추가, 대규모 리팩토링, 무관한 파일 변경, 기존 사용자 변경 되돌리기

## 2. 제품 규칙 (현재 상태)

- **하단 탭 5개 고정**: 달력 / 분석 / 계산 / 전기 / **설정** (탭 ID `database`). 이름·개수·순서 변경 금지. (D-027)
- 소비 입력·수정은 달력 탭. 계산 탭은 환산·환차익만 하고 저장하지 않는다.
- 모바일 우선. 데스크톱은 중앙 정렬 390~430px 컨테이너, 내부 구조는 모바일과 동일. 데스크톱 전용 레이아웃 금지.
- 첫 화면은 실제 앱 화면. 하단 탭에 가려지지 않게 하단 패딩, iOS safe area 고려.
- 환율 출처·고시 시각·조회 시각·고시 단위는 화면에 표시하지 않는다. (D-010)
- 분석 차트 범례는 현재 상태 유지. 임의 변경 금지.

## 3. 돈·환율 규칙 (틀리면 금액이 틀어진다)

- **다중 통화**: 설정에서 고른 통화(KPW 제외)로 입력·표시한다. 거래는 `input_currency`·`input_amount`·저장 당시 `input_to_krw`와 VND/KRW 호환 금액(`amount_vnd`, `amount_krw`, `vnd_to_krw`)을 함께 저장한다. (D-027)
- **과거 거래는 절대 재계산하지 않는다.** 분석에서 다른 통화로 보여줄 때는 화면 환산만 한다. (D-014, D-028)
- 금액 계산은 `lib/`의 도메인 함수로만. 정수/소수 처리는 문자열·BigInt 기반 기존 함수를 쓴다. VND·KRW는 정수, 통화별 소수 자릿수는 ISO 기준(최대 4).
- 환율은 **입력 화면을 열 때마다 최신으로 조회**하고, **저장 직전에 마지막 조회가 60초(`RATE_REFRESH_AFTER_MS`)를 넘었으면 다시 조회해 그 환율로 저장**한다. 60초 이내면 다시 조회하지 않는다(최신성과 저장 속도를 함께 지키는 기준). 저장된 환율은 외부 API 실패 또는 `EXCHANGE_RATE_HEDGE_MS`(2500ms) 초과 시 폴백 전용이며, 폴백 응답만 `stale: true`.
- 비동기로 도착하는 값(환율 등)을 UI state에 복사하지 말고 `useMemo` 파생값으로 둔다.
- 전기: 요금 = (현재값 − 월 첫 입력값) × 단가. 단가는 설정에서 바꿀 수 있고 각 기록에 당시 단가·통화·환율을 저장한다. 0으로 나누기 방어 필수. (D-027)
- Excel: 미리보기 → 서명 토큰 → 사용자 확인 후 기간 교체(트랜잭션). 오류 있는 파일은 반영하지 않는다.

## 4. 서버·보안 규칙

- Supabase 쓰기는 서버 API(`app/api/**`)에서 service role로만. 클라이언트에 service role 노출 금지, RLS 유지.
- 운영에서 `APP_ACCESS_PASSWORD`/`APP_SESSION_SECRET`이 없으면 fail-closed.
- API 입력은 신뢰하지 않는다. 잘못된 JSON·형식 오류는 500이 아니라 400으로 응답한다.
- Supabase 조회는 기본 최대 1000행이다. 기간 제한이 없는 조회는 export처럼 페이지로 나눠 읽는다.
- 로그인 시도 제한이 메모리 기반이라 약한 점은 수용된 위험이다. 다시 논의하지 않는다. (D-029)

## 5. 작업 흐름

1. `docs/TASKS.md` 맨 끝에 항목 추가 (제목 · 범위 · 완료 기준)
2. 한 task만 수정
3. `npm run verify:isolated` — 운영 키를 비운 상태로 lint + 도메인 테스트 + build + 인증/route 테스트. (`npm test`를 직접 실행하면 운영 `.env.local`을 읽으므로 쓰지 않는다)
4. 의존성을 바꿨다면 `npm audit --omit=dev`, DB 권한·migration을 바꿨다면 `node scripts/supabase-access-smoke-test.mjs`
5. TASKS 항목에 결과·검증·**실행하지 못한 항목** 기록
6. 승인 요청 → 커밋 (`feat:`/`fix:`/`perf:`/`chore:`/`docs:`, 앱 변경과 docs 커밋 분리) → push
7. push 후: CI 성공 → Vercel production Ready·SHA 일치 → 읽기 전용 smoke (`/login` 200, 비인증 `/` 307, `/api/transactions` 401, `/manifest.webmanifest` 200, `/sw.js` 200)

## 6. 함정

- **로컬 `npm run dev`는 운영 DB에 쓴다** (dev에서는 비밀번호 검사도 건너뜀). 테스트 데이터는 반드시 지운다. 백업 여부는 묻지 않는다(사용자가 직접 관리).
- `/api/settings`가 가장 느린 경로(0.45~3.3초). 여기에 동기 처리를 추가하지 않는다.
- localStorage에 가계부 캐시가 남는다(`rhojoonviet.cache.v1:`). 캐시를 늘리면 `components/auth/logout-button.tsx`의 삭제 경로도 함께 고친다.
- `next build`는 `.next`를 지운다. dev 서버와 동시에 돌리지 않는다.
- iPhone Safari / 설치형 PWA / VoiceOver는 **실기기 미검증**이다. "검증 완료"라고 쓰지 않는다.
- Supabase CLI는 PATH에 없다 → `npx --yes supabase@2.113.0 ...`(로그인·`link` 완료). 로그인이 풀리면 사용자가 **별도 터미널**에서 `npx --yes supabase@2.113.0 login`을 실행해야 한다(`!` 실행은 TTY가 없어 실패). `db advisors`는 `--linked`를 붙여야 운영 DB를 본다(없으면 로컬 Docker DB에 접속하다 실패).
- **커밋 작성자 메일은 `ryunerho@gmail.com`이어야 한다.** Vercel은 계정과 연결되지 않은 작성자의 커밋을 `Deployment was blocked`로 막는다(CI는 성공해도 운영 미반영). 커밋 전 `git config user.email`을 확인한다. 배포가 막혔으면 기존 커밋을 force push로 고치지 말고, 올바른 작성자로 빈 커밋을 push해 다시 배포한다.
- 배포 확인은 `gh run list`가 아니라 Vercel 배포 상태로 한다. `gh run list --commit`은 전체 SHA가 필요하다(짧은 SHA면 빈 결과).

## 6-1. 토큰 절약 (대화 전체가 매 호출마다 다시 읽힌다)

- **1 Task = 1 세션.** Task 하나가 끝나면(커밋·push·smoke 완료 또는 중단) 다음 Task를 이어서 시작하지 말고 `/handover` 후 새 세션(또는 `/compact`)으로 시작하자고 안내한다. 대화가 약 150k를 넘으면 그 사실을 알린다.
- `docs/TASKS.md`는 전체를 읽지 않는다. `grep -n '^### Task' docs/TASKS.md`와 `tail -n 40`처럼 필요한 범위만 본다. `docs/TASKS_ARCHIVE.md`는 과거 Task를 찾을 때만 `grep`으로 위치를 찾고 그 범위만 읽는다. TASKS.md에 Task가 약 10개를 넘으면 오래된 것부터 보관본 끝으로 옮긴다.
- 300줄이 넘는 파일(`scripts/domain-tests/*.cjs` 500~850줄, `scripts/route-smoke-test.mjs`, `lib/db-excel/transactions.ts` 등)은 통째로 `cat`/`read_file` 하지 않는다. `grep -n`으로 위치를 찾고 `sed -n 'A,Bp'` 또는 `read_file` 구간 읽기로 필요한 범위만 읽는다.
- 이 세션에서 이미 읽은 파일은 바뀌지 않았으면 다시 읽지 않는다.
- 긴 명령 출력(verify, build, 로그)은 파일로 보내고 실패 부분·요약만 본다.

## 7. 사용자와 일하는 방식

- 한국어로, **결론 → 근거 → 남은 위험** 순서로 짧게 답한다.
- 수동 화면 QA를 요청하지 않는다. 화면 확인이 필요하면 자동 테스트를 추가한다.
- 기술 용어보다 "무엇을, 왜"를 먼저 쉬운 말로 설명한다. 설계 판단에는 실측 근거(건수, 응답 시간, 변동 폭)를 붙인다.
- 속도보다 **데이터 정확성·최신성**이 우선이다.

## 8. 상세 규칙 (구 AGENTS.md 병합)

### 8-2. 모바일 UI
- 모든 UI는 모바일 화면을 먼저 기준으로 설계한다. 버튼·입력창·탭은 터치에 충분한 크기를 가진다.
- 설명 문구보다 실제 조작 가능한 UI를 우선한다. 첫 화면은 랜딩이 아니라 앱 기능 화면이다.
- 좁은 모바일 폭에서 텍스트와 버튼이 넘치지 않는지 확인한다.
- 모바일 원칙과 충돌하는 디자인 변경이 필요하면 구현을 멈추고 사용자에게 확인한다.

### 8-3. 배포·Supabase 세부
- 환경 변수는 Vercel Environment Variables로 관리한다. 서버 전용 변수는 클라이언트 번들에 노출하지 않는다.
- DB 클라이언트와 외부 SDK는 lazy initialization을 쓴다. 빌드 시점에 런타임 환경 변수가 없어도 즉시 실패하지 않게 한다.
- 운영 테이블은 RLS를 켜고 `anon`·`authenticated`의 직접 권한을 제거한다. 클라이언트에서 Supabase Data API를 직접 쓰지 않는다.
- 사용자별 RLS 정책은 Supabase Auth를 도입할 때만 별도로 설계한다. Vercel Deployment Protection과 Supabase Auth는 향후 추가 보안 계층 후보다.

### 8-4. 환율·금액 공식
- `vnd_to_krw`는 1 VND당 KRW다. VND→KRW는 곱하고 KRW→VND는 나눈다.
  `amount_krw = amount_vnd * vnd_to_krw`, `amount_vnd = amount_krw / vnd_to_krw`
- 계산 탭에는 설정 통화와 USD의 환율 상태를 표시한다. refresh 성공은 `정상`, 실패는 `이상`이다.

### 8-5. Excel 컬럼 (`lib/db-excel/transactions.ts`)
- 다운로드 컬럼은 업로드 가능한 구조와 일치해야 한다. 업로드 직후에는 DB를 바꾸지 않는다.

### 8-6. 전기 세부 공식
- 일평균금액 = `((b - a) * 단가) / (입력일 - 월초일)`. `입력일 - 월초일`이 0이면 0으로 나누지 않도록 방어한다.
- history는 일자 내림차순이다. history 일평균은 이전 입력일과 현재 입력일 사이 사용금액을 두 입력일 사이 일수로 나눈다.
- 누적금액은 월 기준값부터 현재 행까지의 누적 사용량이다.

### 8-7. 문서 검증
- 문서만 수정했으면 `find docs -maxdepth 1 -type f | sort`로 파일 구조를 확인한다.
- 검증 명령이 실패하면 최종 응답에 실패한 명령과 원인을 적는다.

### 8-8. 작업 중단 조건
다음은 임의로 결정하지 말고 사용자에게 확인한다.
- `docs/DECISIONS.md`의 보류 의사결정이 구현에 직접 영향을 주는 경우
- 공개 배포 보안 방식이 필요한 경우
- DB 데이터를 삭제하거나 덮어써야 하는 경우
- task 범위를 넘는 구조 변경이 필요한 경우

## Agent skills

### Issue tracker

두 문서의 역할은 다음과 같이 나뉜다. 상세 규칙은 `docs/agents/issue-tracker.md`를 따른다.

- `docs/TASKS.md`: 프로젝트 전체의 **공식 작업 목록**. 완료 기준과 검증 결과의 기준 문서다.
- `.scratch/<feature>/`: Matt Pocock Skills가 만드는 **기능별 상세 이슈·요구사항 분석·작업 티켓** (로컬 전용, `.gitignore` 대상, 커밋하지 않는다).
- `.scratch`의 중요한 상태 변화나 완료 결과만 필요할 때 `docs/TASKS.md`에 요약해 반영한다. 같은 작업을 두 곳에 각각 새 항목으로 등록하지 않는다.

### Triage labels

Default five roles (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`), used as `Status:` values. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` + `docs/adr/` at the repo root (`GLOSSARY.md` exists; `docs/adr/` does not yet, created lazily). See `docs/agents/domain.md`.
