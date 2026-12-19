# 작업 목록 보관본 (Task 1~118)

`docs/TASKS.md`에서 옮긴 완료 기록이다. 내용은 고치지 않는다. 새 항목은 `docs/TASKS.md`에만 추가한다.

## 완료

### Task 1: 운영 데이터 백업

- 운영 3개 테이블 JSON 백업
- 행 수와 SHA-256 manifest 생성
- service role 조회 결과와 행 수 대조

### Task 2: Supabase public 접근 차단

- RLS 활성화
- `PUBLIC`, `anon`, `authenticated` 권한 제거
- service role 접근과 익명 차단 스모크 테스트

### Task 3: 의존성 보안 업데이트

- Next.js 16.3.0 업데이트
- 호환 가능한 전이 의존성 패치
- 운영 의존성 감사 0건 확인

### Task 4: 앱 비밀번호 인증 강화

- 운영 환경 fail-closed
- API JSON 인증 오류
- timing-safe 비교와 로그인 횟수 제한
- 인증 설정 누락 스모크 테스트

## 완료된 개선 작업

### Task 5: 문서 현행화

- 탭 순서와 계산 탭 반영
- 달력 소비 입력·수정 흐름 반영
- 운영 인증·Supabase 권한 정책 반영

완료 기준:

- 문서에 과거 `소비` 탭, USD 미사용, RLS 생략, 접근 제어 보류 문구가 남지 않는다.

### Task 6: Excel 업로드 정합성

- 미리보기 결과를 서명 토큰으로 commit에 결합
- 파일 크기·행 수 제한
- 금액·통화·환율 수학적 정합성 검증
- 반영 성공 뒤 조회 캐시 무효화

완료 기준:

- 수정된 commit payload를 거부한다.
- 오류가 있는 파일은 DB를 변경하지 않는다.
- 미리보기와 동일한 기간·행만 원자적으로 반영한다.

### Task 7: 환율 캐시와 로그 보강

- 동시 refresh 요청 병합
- fresh cache 우선 사용
- USD/KRW fallback 로그 보존
- 로그 보존 기간 또는 최대 개수 정책 적용

완료 기준:

- 동시 조회가 외부 제공자와 로그를 중복 호출하지 않는다.
- 외부 제공자 실패 시 유효한 캐시가 일관되게 반환된다.

### Task 8: 전기 계량기 원자성

- 같은 날짜 upsert와 인접 날짜 단조 증가 검증을 DB 원자 작업으로 통합
- 수정·삭제 후 월 요약 정합성 확인

완료 기준:

- 경쟁 요청에서도 날짜 중복이나 계량기 역전이 저장되지 않는다.

### Task 9: PWA·오프라인 안전성

- 로그인 경로 캐시 제외
- 로그아웃 시 앱 셸 캐시 정리
- IndexedDB 오류 처리와 재시도 안내
- Excel 반영 뒤 캐시 무효화

완료 기준:

- 로그아웃 뒤 캐시된 앱 화면이 노출되지 않는다.
- 저장소 오류가 미처리 Promise로 남지 않는다.

### Task 10: 접근성

- 달력 날짜 셀 Enter/Space 입력 지원
- 입력·수정 시트 포커스 진입과 닫은 뒤 복귀
- 상태 메시지의 스크린리더 전달 확인

### Task 11: 회귀 테스트와 CI

- Excel preview/commit 변조 테스트
- 환율 cache/fallback 테스트
- 전기 저장 경계 테스트
- GitHub Actions에 lint, test, audit 추가

완료 기준:

- 로컬 및 CI에서 `npm run lint`, `npm test`, `npm run build`, `npm audit --omit=dev`가 통과한다.

### Task 12: 계산 탭 자동 계산 금액 복사

- 자동 계산 금액의 수정 제한을 유지하며 더블클릭·더블탭 복사 지원
- VND·USD·KRW 표시 금액과 천 단위 구분자·소수점 보존
- 복사 결과 안내와 스크롤·다중 터치 오인 방지

### Task 13: 소비 입력·수정의 금액 → 메모 Tab 이동

- 소비 입력과 소비 수정의 VND/KRW 필드에서 Tab을 누르면 메모에 바로 포커스
- 카테고리·소비일자 직접 선택과 Shift+Tab 역방향 이동 유지

## 이전 준비 — 별도 완료 판정

### Task 14: PC 이전 준비·백업·개발 맥락 인수인계 (2026-09-25)

- 원본 보존, Source/Backups 준비, 암호화 비밀정보와 격리 검증을 사용자 승인.
- 소스/.git 해시 대조·bundle·fsck와 npm ci/lint/test 통과. 앱 코드 변경 없음.
- 외장 하드/다른 PC 복사는 사용자가 나중에 직접 진행.
- 전체 DB 스냅샷/복원, outbox, 비밀정보 복구, 외부 사본·새 PC 검증은 HANDOFF/manifest의 개별 상태 확인.
- 문서 생성만으로 전체 이전 완료라 하지 않는다. commit/push·배포·운영 DB 변경은 승인되지 않음.

## Source에서 개발·운영 관리

### Task 15: Source 운영 연결과 검증 환경 준비 (2026-09-28, 완료)

- 사용자가 이 대화에서 운영 연결·배포·DB 변경·commit/push까지 관리하도록 요청했다. Task 14의 승인 범위는 당시 기록으로 보존한다.
- Source의 Git 원격·작성자·push dry-run, Vercel 연결, Supabase 연결과 migration 이력 대조를 수행한다.
- 기존 로컬 환경변수를 비밀값 출력 없이 복구하고 service role 읽기·익명 차단을 확인한다.
- 운영 설정이 있는 Source에서도 `npm run verify:isolated`로 lint/test/build를 실행할 수 있게 한다.
- 최신 결과와 DB 전체 백업 등 남은 조건은 `docs/OPERATIONS.md`에 기록한다.
- 앱 기능·UI/UX·의존성·운영 데이터·기존 인수인계 문서는 보존한다. 이 준비 작업 자체의 배포·commit/push는 수행하지 않는다.
- 완료 검증: Git push dry-run, Supabase 3테이블 읽기·익명 차단, migration 8개 이력 일치, `npm run verify:isolated`(lint/test/build) 통과. DB 전체 백업·격리 복원 및 이전 관련 미완료 항목은 Task 14와 OPERATIONS에서 계속 관리한다.

### Task 16: 전기·달력 수정 저장 완료 팝업 통일 (2026-09-28, 완료)

- 전기 신규 저장·수정 저장 및 달력 소비 수정 저장에 기존 달력 신규 저장과 동일한 완료 팝업을 사용한다.
- 신규/수정 및 소비/계량기에 맞는 제목·본문을 표시한다. 오류와 삭제 안내, 저장 데이터 처리 방식은 유지한다.
- 완료 검증: 운영 키를 제외한 `npm run verify:isolated`(lint/test/build) 통과. 모의 API 브라우저 검증에서 모바일 390px·데스크톱의 성공·실패·닫기·재저장·월 변경·스크롤 후 팝업 표시를 확인했다.

### Task 17: 의존성 보안 감사 보완 (2026-09-28, 완료)

- Next.js·eslint-config-next를 16.3.0 → 16.3.6으로 맞추고, sharp 0.35.3 → 0.35.5와 개발 도구의 js-yaml 4.3.1 → 4.3.2를 lockfile에 반영했다. 새 override 없이 기존 버전 계열의 공식 수정판을 사용한다.
- 기존 UI/UX·기능·운영 데이터·미커밋 인수인계 및 로컬 검증 설정을 보존한다.
- 완료 검증: `npm audit --omit=dev`와 개발 의존성을 포함한 `npm audit` 모두 취약점 0건. `npm run verify:isolated`(lint/test/build), 모의 API 모바일·데스크톱 저장 팝업 검증, 앱 아이콘 PNG 응답 검증 통과. 아이콘 검증의 첫 네트워크 제한 오류는 네트워크 허용 재실행으로 해소했다.
- [Next.js 16.3.6 보안 릴리스](https://github.com/vercel/next.js/releases/tag/v16.3.6), [sharp 수정 공지](https://github.com/lovell/sharp/security/advisories/GHSA-rgj7-g3m4-5g8c), [js-yaml 수정 공지](https://github.com/advisories/GHSA-2883-xcg3-v3hh)를 확인했다.

### Task 18: 전기 동일 날짜 수정 확인과 Enter 저장 (2026-09-28, 완료)

- 신규 입력 날짜에 기존 기록이 있으면 서버가 확인 응답을 반환하고, 기존·새 수치를 보여주는 팝업에서 수정 저장을 선택한 뒤 반영한다. 취소 시 입력을 유지하며 확인 후 기존값 변경·삭제·조회 실패를 처리한다.
- History 수정 입력을 폼으로 처리해 Enter로 수정 저장한다. 빈 입력·문자 조합·연속 제출은 저장하지 않거나 중복 요청을 막는다.
- 기존 완료 팝업·계산·DB 원자적 수치 검증과 UI 구조를 유지한다. DB 함수·스키마 및 운영 데이터는 이번 검증에서 변경하지 않는다.
- 완료 검증: `npm run verify:isolated` 통과(lint, 도메인 16개, build, 인증 경계, API 11개). 모의 API 모바일 390px·데스크톱 1280px에서 확인·취소·Escape·과거월·기존값 변경·실패 후 재시도·Enter·IME·연속 제출 및 팝업 레이아웃을 확인했다. DB 동시 요청의 원자적 확인 한계는 D-021에 기록했다.

### S00: Excel 내보내기 전체 거래 조회·누락 방지 (2026-10-01, 로컬 구현·검증 완료)

- 단일 SELECT를 최대 1,000행 페이지 조회로 바꾸고 `spent_date`, `created_at`, `id` 오름차순으로 안정적으로 정렬한다. 서버 반환 상한이 더 작아도 실제 받은 행 수만큼 진행한다.
- 페이지마다 정확한 전체 건수와 ID 중복을 검사하고, 마지막에 같은 개인·기간 필터의 HEAD 건수를 대조한다. 조회 실패·건수 불일치·누락 페이지·중복 ID가 있으면 Excel을 만들지 않고 재시도를 안내한다.
- 실제 export GET과 Excel 재파싱으로 합성 1,055/2,001행, 137행 서버 상한, 동률 정렬, 특정 기간 양끝·개인 필터, 저장 금액·원본 통화·환율, 빈 기간과 실패 경로를 검증한다. 검증 증거는 `artifacts/s00-export-20261001/`에 보존한다.
- 변경이 없는 데이터셋에서는 전체 행을 조회한다. 여러 조회가 하나의 DB 스냅샷은 아니므로, 같은 총 건수를 유지하는 수정·삭제/삽입과 마지막 HEAD 이후의 쓰기는 완전하게 감지할 수 없다. 동시 쓰기의 일관 스냅샷 정책은 별도 결정·작업이며 이번에 DB 구조나 정책을 추가하지 않는다.
- UI/UX·Excel 9개 컬럼·업로드 정책·운영 데이터·의존성·기존 미커밋 문서를 보존한다. 배포·commit/push는 수행하지 않는다.
- 완료 검증: `npm run verify:isolated` exit 0(lint 오류 0·기존 조사 스크립트 경고 3, 도메인 20개, PWA 구문, production build·TypeScript, 인증 설정·로그인 경계, API 11개). 첫 검증의 SELECT 타입 추론 오류 TS2352는 고정 컬럼 호출로 수정한 뒤 전체 재검증을 통과했다. 실패·성공 로그를 함께 보존하고 독립 코드 검토를 수행했다.

### S02: 로그아웃 실패 안내와 재시도 (2026-10-01, 로컬 구현·검증 완료)

- 로그아웃 응답의 성공 여부를 확인한다. HTTP 오류·네트워크 실패에서는 로그인 화면 이동과 앱 셸 캐시 정리를 실행하지 않고, 접근 가능한 실패 안내와 다시 시도 버튼을 제공한다.
- 같은 이벤트 주기와 지연 응답 중 반복 클릭을 동기적 잠금으로 차단한다. 서버 성공 후에만 기존 앱 셸 캐시 정리·로그인 화면 이동을 실행하며 캐시 정리 오류의 기존 best-effort 동작을 유지한다.
- IndexedDB 오프라인 대기열과 서버 로그아웃의 쿠키·`Clear-Site-Data: "cache"` 범위를 유지한다. 네트워크 오류는 서버 응답 유실일 수 있으므로 세션 상태를 확정하는 안내를 표시하지 않는다.
- 실제 컴포넌트 핸들러를 실행하는 합성 성공·HTTP 500/401/403·네트워크 오류·실패 후 재시도·응답 지연·연속 클릭·캐시 저장소 오류 테스트를 추가했다. 검증·독립 검토·보존 증거는 `artifacts/s02-logout-20261001/`에 기록한다.
- 이 작업은 로컬 구현·검증만 수행한다. 기존 S00과 미커밋 문서·운영 데이터·의존성을 보존한다. commit/push·배포·DB 변경·새 서비스 설정은 수행하지 않는다.
- 완료 검증: 최종 `npm run verify:isolated` exit 0(lint 오류 0·기존 조사 스크립트 경고 3, 도메인 24개, PWA 구문, production build·TypeScript, 인증 설정·로그인 경계, API 11개). 합성 API·새 Edge context의 320px·390px·1280px HTTP 오류/네트워크 오류/지연 9개 시나리오 모두 통과했다. 실패 안내와 재시도 버튼이 하단 탭 위에 함께 보이고, 실제 합성 IndexedDB 항목과 localStorage를 성공 후에도 보존하며 실제 로컬 세션 쿠키 만료와 로그아웃 후 보호 API 401을 확인했다. 초기 가림 상태와 수정 후 스크린샷·geometry를 함께 보존하고 독립 코드 검토를 수행했다.

### U02: 분석 조회 상태 구분과 재시도 (2026-10-01, 로컬 구현·검증)

- 성공한 빈 조회만 소비 0·빈 그래프로 표시한다. 첫 로딩·HTTP 오류·네트워크 실패·15초 응답 지연·서비스 미설정에서는 금액을 확인 전 표시로 두고 빈 데이터와 구분한다.
- HTTP 401은 로그인 필요 안내와 수치·상세 숨김, 503은 서비스 이용 불가, timeout·네트워크 오류는 각 원인과 재시도를 안내한다. 로그인 화면 이동·복구 전체 확장은 U12 후속 범위로 남긴다.
- 같은 월의 이전 성공 결과를 재조회·실패 중 유지할 때 헤더와 안내에 이전 결과임을 표시하고 수정 진입을 막는다. 401에서는 월별 메모리 조회 캐시를 무효화해 다른 월의 캐시가 다시 표시되는 것을 방지한다.
- 일반 재조회·503 중 이미 열린 수정 시트는 유지해 미저장 입력을 보존한다. 시트 원본 월이 선택 월과 같고 표시 가능한 성공 결과가 있을 때만 유지하며, 401·재시도 중에는 숨긴다. 로그인 복구 후 새 성공 조회에서의 편집 상태 처리 전체는 U12로 남긴다.
- 재시도 연속 클릭만 진행 중 요청과 합친다. 저장·삭제·동기화 후 기존 강제 reload는 새 요청으로 대체하며 월 변경·unmount 시 요청을 취소하고 이전 응답의 덮어쓰기를 막는다. 분석만 timeout·이전 결과 보존을 선택하고 달력 기본 정책은 유지한다.
- 도메인 회귀 테스트 5개를 추가해 총 29개로 검증한다. 전체 `npm run verify:isolated`와 합성 Edge 320·390·1280px 29개 시나리오, 상태 문구·재시도 크기/가시성·401 캐시/열린 시트 숨김·월 변경 race·미저장 입력 보존을 검증한다. 증거·독립 리뷰·기존 S00/S02 보존 대조는 `artifacts/u02-analytics-20261001/`에 남긴다.
- 기존 단순 5탭 디자인·차트·통화·거래 계산·운영 데이터·미커밋 문서를 보존한다. 서비스 설정·DB 권한 변경·commit/push·배포 없이 S01은 별도 결정 전 대기한다.


### U04: 낮은 화면의 소비 수정 시트 접근 보완 (2026-10-01, 로컬 구현·검증)

- 390×390 합성 fixture에서 기존 시트 높이 521px·닫기 y=-111px 문제를 재현했다. 시트를 앱 영역 높이 안으로 제한하고 헤더·저장/삭제 영역은 고정하며 입력 영역만 스크롤한다. 닫기 버튼은 44×44 CSS px로 맞춘다.
- 금액 Tab→메모와 본문 높이 축소 시 실제 초점 요소가 가려지면 수정 시트 본문 scrollTop만 조정한다. ResizeObserver는 unmount에서 해제하며 공유 초점 trap·초점 복귀·native form/Enter 저장·금액 계산·저장 payload는 보존한다.
- 전체 npm run verify:isolated exit 0(lint 오류 0·기존 경고 3, 도메인 29, PWA, build/TypeScript, 인증 구성/로그인, API 11). Edge 320/390/430px·낮은 높이·데스크톱·실제 브라우저 200% 확대·합성 키보드 viewport 축소·달력/분석/DB 진입·저장 실패/재시도 15개 시나리오, S02 9개와 U02 29개 기존 브라우저 회귀를 확인했다.
- 합성 localStorage/IndexedDB outbox와 수정 입력을 보존하고 실제 운영 API 쓰기는 차단했다. 실제 iOS 키보드·Safari·스크린리더 검증으로 해석하지 않는다. 근거와 독립 검토는 artifacts/u04-edit-sheet-20261001/에 기록한다.
- 기존 사용자 파일과 S00/S02/U02 변경을 보존한다. 운영 쓰기·DB 권한/서비스 변경·백업/복원·commit/push·배포는 실행하지 않는다. S01 결정은 대기하며 기존 백업 도구/manifest/격리 환경 존재의 읽기 전용 준비 정보만 정리한다.


### U07: 월 선택·검색 label과 입력 오류·상태 알림 접근성 (2026-10-01, 로컬 구현·검증)

- 달력/분석 월 입력에 지속 native label을 연결하고 DB 검색의 기존 표제를 label로 사용한다. placeholder와 입력값에 관계없이 이름을 유지한다. 필드 형태·모바일 5탭·기존 포커스 정책을 보존한다.
- 기존 검색 공백 제출·기간 역전/누락·파일 미선택/크기 오류와 소비 입력의 금액/일자 오류만 aria-invalid/describedby로 연결한다. 소비일자와 파일 이름은 오류/힌트 문구와 분리하며 서버·네트워크 실패는 필드 오류로 분류하지 않는다.
- 공통 StatusMessage의 기본 status 역할을 보존하고 id/role 지원 및 atomic=true를 명시한다. 검색 중/빈 결과는 polite status, 제출·검색·소비 입력 실패는 해당 단일 alert로 알린다. 필드 오류의 복제·중첩 live role·입력마다 추가 live 메시지를 만들지 않는다.
- 전체 npm run verify:isolated exit 0(lint 오류0·기존경고3, domain29/PWA/build/TypeScript/인증/API11). Edge 320/390/430/1280px 실제 CDP AX·키보드 20개와 파일 scope reset/합성 서버 실패 보강1개, 기존 S02 9/U02 29/U04 15 및 큰 필드 경계1개 회귀를 확인했다. 실제 VoiceOver/iPhone 검증으로 해석하지 않는다.
- 사용자 파일·draft/outbox·운영 env·기존 S00/S02/U02/U04를 보존한다. 운영 쓰기·DB/서비스 변경·commit/push·배포는 실행하지 않고 S01 결정은 대기한다. 근거·실패 하네스 기록·독립 검토는 artifacts/u07-accessibility-20261001/에 보관한다.


### S07: 로그인 next 경로의 동일 origin 정규화 (2026-10-01, 로컬 구현·검증)

- 실제 앱 경로 `/`와 query로 선택하는 기존 5탭·legacy spending 복귀를 허용한다. 원문 pathname을 먼저 검사하고 WHATWG URL 파서로 동일 origin과 `/`를 확인하여 절대 URL·protocol-relative·역슬래시·로그인/API/미등록 경로·dot 경로 우회를 `/`로 되돌린다.
- raw/percent-encoded C0·DEL·C1과 다중/부분 인코딩 역슬래시를 검사한다. 최대 4096자·ASCII 디코딩 8회·직렬화 후 길이 제한으로 불확실한 입력은 `/`로 되돌린다. 검사에만 디코딩하며 안전한 query·fragment·한글·리터럴 percent 데이터는 URL의 정규 직렬화 결과로 보존한다.
- 공유 helper를 서버 로그인 페이지·클라이언트 이동 직전·proxy의 next 생성에 적용한다. 중복 next는 기존 첫 값 정책이며 인증 API body·쿠키·권한·설정 누락/보호 API 차단 정책은 유지한다.
- 전체 npm run verify:isolated exit0(lint 오류0·기존경고3, domain33/PWA/build/TypeScript/인증/API11). URL 경계 probe19, 격리 Edge 합성 로그인24와 proxy/API3 검증을 통과했다. 실제 서버 prop·브라우저 목적지·탭 복귀가 일치하고 외부 이동 시도0·합성 draft/outbox 보존을 확인했다.
- 동일 build에서 기존 S02 9/U02 29/U04 15+경계1/U07 20+파일1의 브라우저 회귀75개를 통과했다. 운영 비밀·데이터·권한·서비스·커밋·푸시·배포를 변경하지 않고 S01은 대기한다. 보존 대조와 독립 검토·검증 증거는 artifacts/s07-login-next-20261001/에 기록한다.


### U09: 사용자 화면 용어 정리 (2026-10-01, 로컬 구현·검증)

- DB 다운로드 도움말의 transactions 데이터를 소비 내역으로, 검색 도움말의 transactions/memo를 소비 내역/메모로, 전기 History 제목을 기록으로 정리했다. 두 컴포넌트의 표시 문구 3곳만 바꾸며 Excel(.xlsx) 형식·최대 50건·제품명/단위·기존 의미를 보존한다.
- API 필드명·DB 스키마·코드 식별자·Excel 컬럼/다운로드 파일명·검색/저장 동작·5탭/레이아웃·기존 성공/오류/접근성 label은 유지한다. 원래 문자열을 역치환한 파일 hash가 이전 파일과 일치하는 방법으로 문구 외 코드 변경이 없음을 검증한다.
- 최종 npm run verify:isolated exit0(lint 오류0·기존경고3, domain33/PWA/build/TypeScript/인증/API11). Edge 320/390/1280px에서 새 도움말·한국어 검색 성공/빈 결과/입력 오류/서비스 실패·다운로드 성공/실패·기록 제목/빈 기록/합성 기록·기존 label/계약 30개 검증을 통과했다. 외부 이동/실제 사용자 데이터 쓰기는 없으며 최초 하네스의 label/cache 가정 오류 기록도 보존했다.
- 기존 677개 파일·사용자 변경·S00/S02/U02/U04/U07/S07·운영 env·HEAD·빈 staging을 보존한다. 증거는 artifacts/u09-language-20261001/에 기록한다. 커밋/푸시/배포·운영 변경 없이 U08 터치 영역은 별도 순차 범위이고 S01은 계속 대기한다.


### U08: 작은 터치 영역과 달력 금액 식별 경로 (2026-10-01, 로컬 구현·검증)

- 달력·분석 이전/다음 월 버튼과 월 입력, 공통 통화 버튼, 전기 통화 버튼, 빠른 입력 닫기 버튼을 실제 native 요소 기준 최소 44px 높이·폭으로 조정했다. 인접 영역을 덮는 가상 hit 영역 없이 기존 색상·아이콘·5탭·모바일 컨테이너·이벤트를 유지한다.
- 큰 월 합계가 통화 버튼을 화면 밖으로 밀던 기존 상태는 합계 영역 min-width/wrapping과 통화 영역 shrink 방지로 처리했다. 달력 금액의 원금액·통화·정수/축약 정책·9px 글꼴은 유지하며 잘림을 말줄임으로 표시하고 기존 전체 금액 aria/선택 상세에 native title을 보완했다. 320px 7열 날짜 셀 폭 약 40.9px은 기존 제약으로 남으며 전면 레이아웃 변경은 하지 않았다.
- npm run verify:isolated exit0: lint 오류0·기존 경고3, domain33, PWA, build/TypeScript, 인증 설정, API11. 격리 Edge 320/390/430/1280px 및 실제 브라우저 200% 확대의 U08 30건+물리 화면 추가6건과 기존 개선 회귀132건, 총168건을 통과했다. 44px 실측·인접 겹침·중복 클릭·키보드 포커스·가로 스크롤·큰 금액 전체 식별 경로를 확인했다. 실제 iOS Safari/VoiceOver 검증으로 해석하지 않는다.
- 기존 708개 파일을 SHA256으로 비교해 허용된 5개 컴포넌트와 이 기록 외 변경·누락이 없음을 확인한다. 운영 env·HEAD·staging과 기존 도메인 테스트/개선 자료를 보존한다. 독립 리뷰 및 근거는 artifacts/u08-touch-targets-20261001/에 기록한다. API·데이터·제품 기능 확대, 운영 연결·DB/권한 변경·commit/push·배포는 수행하지 않는다. S01은 계속 대기한다.


### U13: 분석 차트 작은 조각 라벨 겹침 (2026-10-01, 로컬 구현·검증)

- 320px에서99.5%+0.1%×5의 라벨10쌍·일반 분포1쌍이 겹치는 것을 재현했다. PieChart의 absolute 라벨 배치만 원형 바로 아래 정상 흐름의 줄바꿈 범례로 옮겼다. 작은 항목을 숨기거나 기타로 합치지 않는다. 모든 라벨은 읽기용 진한색/12px로 표시하며 조각·테두리의 고정 팔레트, 원형208px·segments·합계·통화·카테고리 정책·아래 선택 목록을 보존한다.
- 실제0금액 제외와 양수지만 기존 비율 정밀도상0.0%인 항목 보존을 각각 확인했다. 비율의 기존 소수2자리 내림·라벨 소수1자리·목록 정수반올림은 바꾸지 않는다. 긴 한글은 같은 PieChart 소스의 테스트 전용 렌더로 확인하며 제품의 고정6개 카테고리를 바꾸지 않는다. SVG는 장식으로 숨기고 이름 있는 native ul/li에 비율 정보를 제공하며 새 focus/live 영역을 추가하지 않는다.
- npm run verify:isolated exit0: lint 오류0·기존 조사자료 경고3/domain33/서비스워커 문법/build·TypeScript/인증/API11. 320/390/430/1280px·실제200% browser zoom의 U13 50건(기하80·정확성70·AX70), 이전168건 회귀, 총218건을 통과했다. 라벨 겹침/가로 넘침0, 흰 카드 위 범례 글자 대비 최소17.83, 각 항목 스크롤 판독·카테고리 선택/수정·월/통화/키보드 경로를 확인했다. 실제 iOS Safari/VoiceOver 검증으로 확대 해석하지 않는다.
- 기준906개 파일 중 이 컴포넌트와 TASKS 추가 기록만 허용해 원본/이전개선/운영env/HEAD/빈staging을 보존한다. 독립리뷰·근거는 artifacts/u13-chart-labels-20261001/에 기록하며 빠른 개선 묶음의 통합 미리보기 QA 범위도 같은 폴더에 준비했다. 새 라이브러리·API/데이터 기능·운영/DB/권한 변경·commit/push/배포 없이 S01 대기를 유지한다.


### U13 제외: 사용자 통합 QA 선호에 따른 기존 차트 복원 (2026-10-01)

- 사용자 피드백: "분석 차트 범례는 기존처럼 표시하는게 더 좋아. 이 부분을 제외하고는 모든 QA 통과했어." 분석 차트 U13 변경만 제외하고 나머지 통합 QA는 사용자 통과로 기록한다. 추가 범례 디자인이나 충돌 회피 해법은 구현하지 않는다.
- U13 적용 직전의 정확한 analytics-baseline.txt와 manifest SHA256으로 PieChart를 복원했다. 전체 analytics 컴포넌트가 U13 이전 파일과 byte/hash 동일하며, 복원 전후 PieChart 바깥도 동일하다. U02 상태 처리/U07 입력·상태 접근성/U08 터치 크기·금액 식별 등 다른 개선과 팔레트·금액·분류·API는 보존한다.
- 원형 위 absolute 라벨 위치·기존9px/색상/표현을 그대로 복원했다. 작은 조각/긴 텍스트의 기존 겹침 한계도 돌아간다(320px99.5%+0.1%×5에서10쌍, 일반 fixture1쌍). 라벨 겹침0을 현재 채택 상태의 완료 기준으로 주장하지 않는다.
- npm run verify:isolated exit0: lint 오류0/기존 조사자료 경고3/domain33/SW문법/build·TypeScript/인증/API11. 관련 U02/U04/U07/U08 회귀102건, 원래 차트의 표시/숫자 관측45건, 실제 합성 미리보기11건을 확인했다. 320/390/430/1280px·실제200%의 원래 표시·비율/금액을 확인하며, 차트45건은 겹침 해소·새 chart ARIA 검증이 아니다.
- localhost3343 합성 미리보기도 복원된 빌드로 재시작했다. 같은 Windows PC에서 새로고침해 확인한다. 제품 변경은 차트 복원만이며 운영env·DB·권한·S01·commit/push·배포는 변경하지 않는다. 근거와 현재 미리보기 실행 스크립트는 artifacts/u13-revert-chart-labels-20261001/에 기록한다.


### 승인된 개선 묶음 운영 반영 (2026-10-01)

- 사용자 통합 QA에서 U13 범례 변경을 제외한 나머지 개선을 통과했고, U13 이전 차트로 복원한 상태의 커밋·푸시·운영 반영을 승인했다. S00/S02/U02/U04/U07/S07/U09/U08 및 U13 제외 상태만 반영한다.
- 최종 npm run verify:isolated exit0: lint 오류0·기존 조사자료 경고3, domain33, SW문법, build/TypeScript, 인증 설정, API11. U13 이전 차트 파일과 byte/hash 일치를 다시 확인했다. login-form의 기존 EOF 공백만 정리해 diff 검증을 통과했다.
- 기존 운영 준비 문서·package.json·격리 검증 설정·supabase 로컬 캐시는 이 묶음에서 제외하고 보존한다. 작업 목록도 기존 미커밋 준비 기록을 제외한 승인 작업 기록만 선택해 커밋한다. DB 스키마·권한·인증정보·의존성 변경이나 새 개선은 추가하지 않는다.
- main push의 Git 자동 배포를 사용하고 동일 커밋을 CLI로 중복 배포하지 않는다. 커밋·CI·Vercel SHA/운영 별칭 연결과 읽기 전용 점검의 최종 근거는 artifacts/release-approved-improvements-20261001/에 보존한다.

### U01: 탭 왕복 상태 보존 (2026-10-01, 로컬 검증·미배포)

- 기존 검토의 조건부 mount에 따른 월·통화·검색·계산 입력 초기화를 개선했다. 방문한 탭만 React Activity로 유지하고 숨김 탭의 effect/subscription을 해제한다. 5개 탭·모바일/402px 데스크톱 레이아웃·단일 경로·replaceState 정책은 유지하며 popstate와 동일 탭 연속 클릭을 처리한다.
- 계산의 수동/삭제한 환율을 재활성화·지연 응답·실패로 덮어쓰지 않는다. 환율은 동시에 진행 중인 GET만 병합하고 완료/실패/401 뒤 해제한다. 월별 조회는 fresh cache 복귀 시 취소된 pending을 정리한다. 이에 대한 domain 회귀 3개를 추가했다.
- npm run verify:isolated exit0: lint 오류0/기존 artifact 경고3/domain36/SW 문법/build·TypeScript/인증/API11. fresh Edge·합성 localhost의 U01 47개, 관련 U02 29/U07 20/U08 정상 확대24개 총120개 브라우저 검사를 통과했다. 뒤로/앞으로가기 신규·수정 초안, cache invalidation, 실제 삭제한 환율 빈값, 숨김 조회·중복 클릭·외부요청 없음과 실제 AX 메모 이름을 확인했다.
- 상태 보존은 현재 페이지 메모리/DOM 한정이며 새로고침 영구 초안 저장은 추가하지 않았다. DB 검색은 마지막 snapshot을 보존하므로 다른 탭 수정 후 재검색이 필요하다. U06 검색 경쟁/U12 재로그인/S08 revision과 기존 U13 차트의 작은 라벨 겹침은 완료 주장에 포함하지 않는다.
- native 200% 브라우저 확대 추가 검사에서는 touch/geometry 판정 실패가 남아 통과로 기록하지 않는다. 실제 iPhone Safari/VoiceOver·소프트 키보드·기존 인증 세션을 통한 운영 UI는 미검증이다. 운영 인증 세션 도구가 없어 사용자 profile/cookie 수집·새 운영 로그인 없이 진행했다.
- 독립 검토·최종 로그·사용자 파일/환경/HEAD/staging/분석 차트 보존 근거는 artifacts/u01-tab-state-20261001/에 저장한다. 승인된 U01 로컬 작업 외 commit/push/배포와 운영 DB/스키마/권한/비밀값 변경은 수행하지 않았다. 동일 PC 합성 QA는 http://127.0.0.1:3353/__qa 이며 운영 자료와 연결하지 않는다.
### U01 후속: 200% 확대 검사 실패 분류·해결 (2026-10-01, 로컬·미배포)

- 대표 실패를 DOM hit/touch 좌표/screenshot으로 재현했다. 분석 KRW 중심566,138의 실제touch 좌표도 같았고, 기존 PWA설치 fixed z100 안내가 실제target이었다. U01의 hiddenDOM·sharedscroll·nativezoom 좌표 회귀가 아니라 설치 안내를 닫지 않고 뒤쪽 일반 버튼을 검사한 시나리오 가정 문제였다. PwaProvider/layout은 U13 및 U01 frozen hash와 같으며 변경하지 않는다.
- 검사에서 실제 beforeinstallprompt 안내를 기다려 나중에44px 조작을 검증하고 실제터치로 닫는다. 30일미루기/dialog해제를 확인하고 일반 측정·조작의 안내부재 precondition을 명시했다. 앱UI·CSS·설치정책을 변경하거나 안내DOM을 강제로 제거하지 않는다. 진단없는 초기 일부 실패의 원인을 소급 단정하지 않는다.
- 최종 재실행 U01 47/정상확대24/native200%9 합계80건, errors0/외부요청0. native200%는 실제browserZoom2/pageScale1이며 기존6회귀+PWA안내1+U01상태보존2를 통과했다. 앞선 동일source의 U02 29/U07 20까지 전체 관련 근거129건이며 이번 후속에 U02/U07을 재실행한 것으로 표현하지 않는다.
- 제품 검증 source100/BUILD_ID는 그대로며 보완artifact lint·docs목록·기존 사용자파일/env/HEAD/staging/차트 보존을 확인한다. 독립후속보고서와 원인·최종로그는 artifacts/u01-tab-state-20261001/ZOOM_RESOLUTION_KO.md 및 zoom-followup/에 저장한다. 실제iPhone/VoiceOver/운영인증UI 미검증은 제품검사 실패와 분리하며 U01의 검색snapshot/S08/영구초안/U13 기존한계는 유지한다. commit/push/배포·운영자료/권한/비밀변경 없음.
### U01 사용자 QA·운영 반영 승인 (2026-10-01)

- 사용자가 Rhojoonviet QA 통과를 확인하고 U01의 커밋·푸시·배포를 명시 승인했다. U01 앱4개+회귀스크립트1개와 해당 작업기록만 반영하며, 기존 준비문서/로컬설정/원래차트/DB/권한/비밀값/다른 개선은 보존한다.
- 최종 npm run verify:isolated exit0: domain36/API11/SW문법/build·TypeScript/인증경계/lint 통과. 200%확대의 기존 설치안내 미닫힘 검사 가정을 정상 나중에 UI 처리로 해결했고 후속 재실행80건(확대9 포함)·관련 전체근거129건과 독립검토를 통과한 상태를 유지한다.
- main push의 Git 자동배포만 사용하며 같은SHA를 CLI로 중복 배포하지 않는다. 정확한 커밋·CI·Vercel 운영 별칭 일치와 운영 읽기전용 검증 결과는 artifacts/release-u01-20261001/에 기록한다. 실제 로그인 후 운영자료 쓰기·실제iPhone/VoiceOver 미검증을 완료로 주장하지 않는다.
### S10 1단계: API 변경 요청의 Origin 경계 (2026-10-02, 로컬 검증·미배포)

- 사용자 재개 요청에 따라 중단 인계·HEAD·작업 트리·실행 프로세스를 먼저 대조했다. U01 완료 HEAD 556a8b236adbb366f320736d0e162a8c39633b9d 및 기존 변경을 보존하며 S10 로컬 수정·검증 범위만 진행한다. 어제의 기준 파일은 보존하고 잘못 복사된 approvedFiles 메타데이터를 정정한 새 resume-baseline을 만들었다.
- proxy의 공개 경로·개발 인증 우회보다 먼저 모든 API의 안전하지 않은 메서드를 검사한다. 명시적 외부/잘못된 Origin과 Sec-Fetch-Site cross-site/same-site는 JSON 403·no-store로 거부한다. API matcher를 확장자 경로와 /api까지 적용한다. 정상 같은 출처 및 Origin 없는 기존 호출은 기존 세션·운영 fail-closed 정책을 유지한다.
- Origin은 하나의 직렬화된 HTTP(S) 출처여야 하며 사용자정보·경로·query·fragment·null·다중 출처를 거부한다. 런타임 request.url의 프로토콜과 실제 Host를 비교하고 helper에서 X-Forwarded-Host/Proto를 직접 읽지 않는다. Next가 전달 프로토콜로 URL을 구성하는 upstream 경계는 실제 HTTP 검사로 확인했다. 원시 소켓 프로토콜을 검증한다고 주장하지 않는다.
- 최종 npm run verify:isolated exit0: lint 오류0·기존 artifact 경고3, 도메인41/SW문법/build·TypeScript/인증설정, 신규 Origin HTTP47 및 기존 API11 통과. 새 임시 프로필을 확인한 headless Edge 390/1280px의 실제 same-origin JSON·multipart·offline-sync, same-site/cross-site 로그인·로그아웃 폼 거부, 세션·합성 localStorage/IndexedDB 보존 32건 통과. 외부 요청·페이지 오류0. 초기 mock import·프레임워크 프로토콜·fetch Host·CDP 헤더 관측 실패는 보완 후 해소했고 로그를 함께 보존했다.
- 직접 코드 검토와 보존 검사를 수행한다. 별도 독립 검토자는 이번 실행에 없어 독립 검토는 미실행으로 남긴다. 실제 iPhone/Safari/PWA standalone·운영 인증 UI·Vercel HTTPS 배포 검증은 미실행이며 환율 GET의 로그 쓰기/정리 분리는 이번 경계 작업 밖의 후속 범위다. Origin 없는 호출 허용은 기존 호환 정책이며 완전한 CSRF 방어 완료로 주장하지 않는다.
- UI/UX·U01·원래 분석 차트·운영 env·기존 문서·HEAD·staging을 보존하고 DB/권한/운영 설정/비밀값을 변경하지 않는다. S10 commit/push/운영 배포는 별도 승인 범위로 미실행한다. 결과·보존·검토·초기 실패 및 최종 로그는 artifacts/s10-origin-boundary-20261001/RESUME_RESULT_KO.md와 같은 폴더의 20261002 파일에 기록한다.

### S10 독립 검토·사용자 운영 반영 승인 (2026-10-02)

- 별도 GPT 6.1 Sol / Standard 독립 검토 스레드 01a0fa5c-e510-7075-a2ff-8e543ecd3098에서 S10 결함·인증 회귀 없음, domain41 직접 재실행 PASS와 HTTP47/API11/Edge32 근거 대조·diffcheck/보존 통과 결과를 전달받았다. 앞선 로컬 기록의 독립 검토 미실행 상태를 이 후속 결과로 갱신한다.
- 사용자가 S10 커밋·푸시·운영 배포를 명시 승인했다. proxy/helper·domain/route 회귀 스크립트 4개와 S10 작업 기록만 선택해 반영한다. 기존 준비 문서·로컬 검증 설정·artifacts·운영 env·DB/권한/비밀값은 보존한다.
- main push의 Git 자동 배포만 사용하고 동일 SHA를 CLI로 중복 배포하지 않는다. 최종 격리 검증과 원격 main·해당 CI·Vercel production SHA/별칭, 운영 HTTPS의 정상 같은 출처·Origin 없는 호환 호출 및 외부 Origin/Fetch Metadata 거부를 확인한다.
- 운영 검증은 비인증 보호 API와 사용자 세션 없는 logout 응답만 확인한다. 운영 비밀번호 로그인·실제 소비/전기/Excel 저장·환율 로그 변경을 수행하지 않는다. 실제 iPhone/Safari/설치형 PWA는 미검증으로 유지한다. 결과는 artifacts/release-s10-20261002/RELEASE_RESULT_KO.md에 기록한다.

### PWA: 당겨서 새로고침 (2026-10-02, 로컬 구현·미배포)

- 사용자가 iPhone Safari·설치형 PWA용 새로고침을 요청했다. 바깥 화면 최상단에서 한 손가락으로 충분히 아래로 당긴 뒤 놓으면 같은 URL을 전체 재로드한다. 당기는 중/놓기/로딩 상태를 표시한다. 최초 8px 방향 판단, 저항 0.45, 표시 거리 64px(원시 거리 약143px)을 기준으로 하며 일반 위·가로·중첩 스크롤과 입력·키보드·모달은 제외한다.
- 온라인 HTML 사전 GET을 no-store·동일 출처 자격증명·redirect:error·10초 제한으로 확인한 후 재로드한다. 오프라인/실패는 현재 화면을 보존하며 재시도할 수 있다. 요청 전후에 저장·삭제·Excel 처리·PWA 동기화와 입력 상태를 확인한다. 방문한 숨겨진 탭까지 미저장 소비·전기·계산·파일·DB 기간/검색 입력을 확인하고 native 확인에서 취소하면 보존한다. 확인하면 입력을 버리고 전체 재로드하므로 일시적인 화면 선택/메모리 상태는 초기화될 수 있다. localStorage/IndexedDB를 삭제하지 않는다.
- 전체 npm run verify:isolated exit0: lint 오류0·기존 artifact 경고3, domain44, SW 문법, build·TypeScript, 인증 구성, Origin HTTP47/API11 통과. 390/430/1280px fresh Edge 실제 CDP touch 검사64 통과·외부 요청0·페이지 예외0. 합성 API 데이터 검사는 worker 우회를 명시하며 10,000→60,000 갱신을 확인했다. 별도 실제 활성 worker 재로드는 인증/탭 URL/localStorage만 확인하며 최신 운영 자료 검증으로 확대하지 않는다. 390px 로딩 screenshot을 시각 검토했다.
- 첫 격리 빌드는 sandbox 폰트 네트워크 제한으로 실패해 같은 격리 명령을 네트워크 허용 환경에서 재실행했다. 초기 브라우저 fixture의 짧은 화면 스크롤 전제·worker API interception·숨겨진 입력 선택자·너비별 dialog 응답 초기화 오류는 수정해 재검사했고 실패 로그도 보존한다. 실행 연결 두 차례 단절은 복구됐고 최종 검증을 완료했다.
- 시작 baseline1708파일, 기존 미커밋 준비 문서/설정·운영 env·Vercel 연결·S10 HEAD b43ab9553f2b00540e97ce2d1a584df7e6d2abc5·빈 staging을 보존한다. 의존성·DB·인증·보안·자격증명 변경 없음. 사용자가 전달한 S10 Safari/PWA 실기기 PASS와 이번 기능의 미실행 실기기 QA는 구분한다. 새 commit/push/배포는 승인 범위 밖이며 실행하지 않았다. 근거는 artifacts/pull-refresh-20261002/RESULT_KO.md 및 검증·브라우저·보존 로그다.

### PWA 당겨서 새로고침 운영 반영 승인 (2026-10-02)

- 사용자가 검증한 담당 앱의 pull-to-refresh 변경만 커밋·푸시·운영 배포하도록 명시 승인했다. 소스/입력 보호 표식/도메인 회귀13파일과 이 작업 기록만 반영하며 기존 미커밋 준비 문서·설정·artifacts·DB·인증·환경·자격증명을 보존한다.
- 직전 동일 소스의 격리 lint/domain44/build·TypeScript/인증/SW/Origin47/API11 및 fresh Edge64 검사가 통과했다. 실제 iPhone Safari·설치형 PWA는 사용자가 운영 배포 후 검사할 예정이며 이 배포의 완료 검증으로 표시하지 않는다.
- main push에 의한 Git 자동 배포 하나만 사용하며 별도 CLI 중복 배포는 하지 않는다. 원격 main/필수 Quality CI/Vercel production SHA·별칭/비인증 운영 smoke를 확인한다. 결과는 artifacts/release-pull-refresh-20261002/RELEASE_RESULT_KO.md에 기록한다.

### PWA: 달력 콘텐츠 당김·Safari/PWA 분리 피드백 수정 (2026-10-02, 로컬·미배포)

- 선행 61e8c8e는 사용자가 직접 푸시했고 원격 main/필수 Quality CI/Vercel production SHA 일치·GET smoke17 통과를 먼저 확인했다. 새 iPhone 피드백은 달력 셀에서 당김이 안 되는 문제와 자연스러운 사용감이며, 이번 승인 범위는 수정/검증만이다.
- 기존 input/버튼/링크 일괄 제외에서 입력·label·editable만 제외하도록 좁혔다. 최상단의 버튼/달력 셀/콘텐츠에서도 수직 의도를 확인한 뒤만 제스처를 소유한다. 짧은 탭 허용10px은 기존 달력 이동 허용과 맞추고 가로/상향/중간/중첩 스크롤은 유지한다. 당김을 소유한 경우에만 default를 막고 후속 클릭을 차단한다. 날짜 탭/더블탭/550ms 길게 누르기/월 버튼·입력 동작 자체는 바꾸지 않았다.
- PWA와 기타 브라우저는 120*(1-exp(-(dy-10)/180)) 저항, 표시64px 임계값(원시 약147px), 최대120px 접근, rAF 콘텐츠 이동, 240ms 복귀·로딩64px 유지, safe area 안내와 reduced-motion을 사용한다. 아래 탭은 이동시키지 않는다. 기존 온라인 probe/10초 제한/중복 잠금/숨겨진 탭 입력 확인·취소 보존/오프라인·오류 보호를 유지한다.
- iOS Safari 탭은 document 스크롤/고정5탭으로 브라우저의 네이티브 당김을 허용하며 추가 앱 fetch/reload/당김 이동은 하지 않는다. 정상 상태엔 non-passive touchmove listener가 없다. 입력·미저장·처리·모달·오프라인 보호 동안만 HTML capture의 취소 가능한 수직 당김을 막고 안내한다. beforeunload는 입력·처리 때의 보조 수단이며 모바일에서 신뢰성 제약이 있다. 실제 sheet는 native 모드에만 viewport 고정·배경 root scroll 잠금/복원으로 보존한다.
- 최종 npm run verify:isolated exit0: lint 오류0·기존 artifact 경고3, domain45/SW/build·TypeScript/인증/Origin47/API11. Fresh Edge 실제 CDP touch390/430/1280px92개 통과·외부 요청0·페이지 예외0: 기존64, 달력8*3, Safari 모드4. UA/navigator.standalone 에뮬레이션을 사용하므로 실제 Safari의 네이티브 spinner·재로드·취소 가능 여부 증명으로 확대하지 않는다. 당김/로딩 screenshot도 확인했다.
- 검사 생성기의 중첩 template 구문 오류 및 DOM 직접 직렬화/월 버튼 이름 fixture 오류는 수정·재실행했다. 모달 root lock 코드는 설정·정리가 같은 mount effect에서 이루어지도록 고쳤다. 실패·중간 검증 로그를 보존하며 최종 미해결 검사 실패는 없다.
- baseline1773파일, 기존 TASKS prefix·준비 파일·운영 env·Vercel 연결·HEAD61e8c8e·빈 staging·기존 차트/데이터·자격증명을 보존한다. 실제 iPhone Safari/설치형 PWA/VoiceOver 재검사, 새 commit/push/배포는 미실행이며 별도 승인 범위다. 결과와 구현 한계는 artifacts/pull-refresh-natural-20261002/RESULT_KO.md에 기록한다.

### PWA 달력 당김·Safari/PWA 분리 운영 반영 승인 (2026-10-02)

- 사용자가 최종 검증된 이번 수정의 커밋·푸시·운영 배포를 명시 승인했다. 위 피드백 수정 기록의 로컬 전용 승인 범위는 이 후속 승인으로 확장되었다. 코드12파일과 해당 작업 기록만 반영하며 기존 준비 문서/설정/환경/자격증명/DB를 보존한다.
- 동일 소스의 격리 lint/domain45/SW/build·TypeScript/인증/Origin47/API11, fresh Edge CDP92 검사와 최종 lint가 통과했다. 실제 iPhone Safari·설치형 PWA·VoiceOver는 미실행이다.
- main push 자동 배포 하나만 사용한다. 승인 검토가 거부하면 정확한 호출/이유를 기록하고 중단하며 승인 정책·권한·보안 설정 변경 또는 우회 경로를 사용하지 않는다. 지원되는 명시 승인 전달 절차만 공식 문서를 근거로 진단한다. 배포가 진행되면 원격 main/Quality CI/운영 SHA/읽기 전용 smoke를 확인한다. 결과: artifacts/release-pull-natural-20261002/RELEASE_RESULT_KO.md.

### R01: GitHub 복구 인계와 격리 검증 공유 (2026-10-02)

- 사용자가 필요한 복구 문서/검증 도구를 기존 GitHub 저장소에 commit/push하도록 승인했다. 현재 계정 접근과 필요한 키의 재발급 경로는 사용자가 확인했으며 실제 값 조회/재발급/DB 백업/복원/권한 변경은 수행하지 않는다.
- RECOVERY에 새 PC의 clone/npm ci/verify:isolated/audit 순서, 환경변수 이름·보관 위치·승인된 재설정 순서, 미동기화 소비/초안 소실과 클라우드 데이터 경계를 기록한다. HANDOFF는 날짜별 원문으로 보존하며 현재 안내를 연결한다.
- package.json에는 verify:isolated만 공유하고 기존 로컬 dev 바인딩 변경은 보존한다. 앱 런타임 소스/lockfile/runtime 명령/운영 설정은 기존35fdc7f와 동일하게 유지한다. Supabase CLI 캐시는 gitignore로 제외한다.
- 실제 비밀값/사용자 데이터/로그/artifacts/로컬 백업은 커밋 대상이 아니다. 선택 범위 비밀 검사, 격리 명령의 자식 환경 검사와 깨끗한 checkout에서 문서 명령 재현을 필수 조건으로 삼는다. main push로 자동 배포되면 같은 런타임 소스/CI/운영 SHA/읽기 전용 smoke를 확인하고 별도 CLI 중복 배포는 하지 않는다.
- 앞선 GitHub-only 조사: 새 clone/빈 npm cache/Node24.19/npm11.17에서 lint0경고/domain45/SW/build·TypeScript/auth/Origin47/API11/audit 취약점0. 실제 새OS/MFA 복구/DB migration 적용·백업 복원/실제 iPhone은 미실행이었다. 새 문서·도구 커밋의 검증은 해당 Quality CI 기록으로 구분한다.

### Task 19: 분석의 표시 통화를 설정 통화로 통일 (2026-10-14, 로컬 구현·검증)

- 분석 월의 우세 입력 통화 선택을 제거하고 설정에서 선택한 통화를 표시 기준으로 사용한다. 기존 거래를 포함해 모든 거래를 합산하며, 다른 입력 통화는 저장 KRW 금액에서 현재 환율로 화면 환산한다.
- 분석 API, 차트·카테고리·상세 금액의 UI/UX는 유지한다. 기존 거래의 원본 통화·금액·저장 환율·KRW 금액과 운영 DB는 변경하지 않는다.
- 혼합 VND/PHP 합성 거래로 PHP 환산 합계와 원본 VND 보존을 domain test로 검증하고 `npm run verify:isolated`를 실행한다. commit/push·배포·운영 DB 변경은 이 작업 범위에 포함하지 않는다.
- 결과: lint 오류 0(기존 `artifacts/` 경고 3개), domain 50개, PWA 구문 검사가 통과했다. 기본 Turbopack build는 첫 실행에서 Google Fonts 네트워크 제한, 네트워크 허용 재실행에서 runner 하위 프로세스 오류로 실패했다. 같은 격리 환경의 `next build --webpack`은 컴파일·TypeScript·정적 페이지 생성까지 통과했고, 인증 smoke, Origin 47개, API route 11개 검사도 통과했다. commit/push·배포·DB 쓰기는 하지 않았다.

### Task 20: 저장소 위생과 문서 정합성 정리 (2026-10-19, 로컬 검증)

- 사용자가 재개 전 정리 목록(`CLEANUP.md`)과 권장 실행 순서를 승인해 저장소 위생·문서 드리프트만 수정했다. 앱 런타임 코드·DB 스키마·권한·의존성·환경변수는 변경하지 않는다.
- `.gitignore`에 `/artifacts/`를 추가해 QA 증거 폴더가 `git add -A`로 커밋되는 경로를 막았다. 기존 파일은 삭제·이동하지 않았고 추적 상태도 그대로다.
- `eslint.config.mjs`의 `globalIgnores`에 `artifacts/**`를 추가해 lint 경고 3건의 발생원을 분리했다. 제품 소스 검사 범위는 바꾸지 않았다.
- 문서 정합성: `docs/RECOVERY.md`·`docs/OPERATIONS.md`의 migration 수를 8개에서 9개로 맞추고(2026-10-14 `20261014000000_multi_currency_settings.sql`), README·RECOVERY의 Node/npm 실측값을 Node22.22.2/npm10.9.7로 정정했다. CI Node22, Vercel Node24.x 구분은 유지한다. 날짜가 붙은 조사·인수인계 기록(HANDOFF, OPERATIONS 2026-10-02 문단, TASKS 과거 항목)은 당시 상태이므로 수정하지 않았다.
- `AGENTS.md`와 `docs/OPERATIONS.md`의 "Codex" 단일 도구 표현을 저장소에서 작업하는 에이전트 기준으로 중립화했다. 규칙 내용 자체는 변경하지 않았다.
- 검증: `npm run lint` 0문제(경고 포함 0), `npm run test:domain` 52개 통과, `npm run test:pwa` 통과, `npx tsc --noEmit` 통과. `npm run verify:isolated`의 build 단계는 이 작업 환경의 파일 삭제 가드(50건 승인 요구)로 실행할 수 없어 lint·도메인·PWA·TypeScript로 대체했고, 빌드 확인은 사용자 터미널 또는 GitHub Quality CI에 맡긴다.
- `package.json`의 `dev --hostname 127.0.0.1`은 별도 커밋으로 분리한다. 운영 DB 접근 방식은 사용자 결정에 따라 현행(운영 프로젝트 + service role)을 유지하며, 작업 전 최신 덤프를 별도로 생성한다.

### Task 21: S01 로그인 시도 제한을 수용된 위험으로 확정 (2026-10-19, 문서 결정)

- 사용자가 S01(비밀번호 추측 제한의 지속성 부족)을 지금 구현하지 않고 개인용 앱의 수용된 위험으로 관리하기로 결정했다. 결정 내용과 유지 조건은 `docs/DECISIONS.md` D-029에 기록했다.
- 코드·설정·DB·의존성은 변경하지 않는다. `lib/auth/login-rate-limit.ts`의 현재 구현(모듈 메모리 Map, 15분/5회)과 운영 접근 제어 방식은 그대로 유지한다.
- 이 기록으로 2026-10-01 리뷰 이후 반복되던 "S01 대기" 표기를 종료한다. 다중 사용자 확장, 반복적인 로그인 실패 관측, 비밀번호 정책 완화 중 하나가 생기면 D-029의 유지 조건에 따라 다시 연다.
- 검증: 문서만 변경했으므로 `npm run lint` 0문제와 `git diff --check`로 확인한다. 앱 런타임 동작과 운영 데이터는 변경하지 않았다.

### Task 22: 환율 수신 전에 입력한 소비의 KRW 환산 미반영 수정 (2026-10-19, 로컬 구현·검증)

- 사용자 보고: 소비 입력(또는 수정)에서 환율 상태가 도착하기 전에 VND 금액을 입력하면 KRW 금액이 0으로 표시되고, 환율이 도착한 뒤에도 수신된 환율을 반영하지 못한 채 0으로 남는다.
- 원인: `useSpendingForm`이 KRW 금액을 state로 두고 입력 이벤트가 발생한 순간의 환율로만 계산했다. `/api/settings`(환율 조회 포함)는 최초 응답까지 실측 0.45~3.3초가 걸리고 그동안 `ratesToKrw`는 비어 있어 KRW은 빈 값이 된다. 환율이 도착해 `ratesToKrw`가 바뀌어도 KRW을 다시 계산하는 경로가 없어, 저장 버튼만 활성화되고 KRW은 0(placeholder)으로 남았다. 같은 구간에서 환율 상태가 실제로는 정상인데 `이상`으로 표시됐다.
- 수정: KRW 금액을 state가 아닌 `amountInput`과 현재 환율에서 파생시키는 `useMemo`로 바꿔, 환율이 늦게 도착해도 자동으로 반영되게 했다. 온라인 저장은 `amountKrw`가 계산된 경우에만 활성화되고, 수신 전에는 환율 상태를 `조회 중`으로 표시한다.
- 수정 팝업은 저장 시점 환율(D-014)을 그대로 쓰므로 대기 문제가 없다. 다만 금액을 파생값으로 계산하도록 바꾸고, 저장 환율이 없거나 유효하지 않을 때만 설정 환율로 대체해 늦게 도착한 환율도 반영되게 했다. 저장 환율이 있으면 기존과 동일하게 그 환율을 쓰므로 과거 거래 재계산은 일어나지 않는다.
- 계산 탭(`use-exchange-calculator`)은 이미 `ratesToKrw` 변경 시 입력값을 다시 계산하고 있어 같은 결함이 없음을 확인했고, 이번에 변경하지 않았다.
- 검증: `npm run lint` 0문제, `npm run test:domain` 52개 통과, `npm run test:pwa` 통과, `npx tsc --noEmit` 통과. Edge CDP로 `/api/settings` 응답을 붙잡아 재현·확인했다. 수정 전: 수신 전 `이상`/KRW 빈 값 → 수신 후에도 KRW 빈 값, 저장 버튼 활성. 수정 후: 수신 전 `조회 중`/KRW 빈 값/저장 비활성 → 수신 후 KRW `2,578`(50,000 VND × 0.05155121), 저장 활성. 수정 팝업은 98,000→5,133, 123,456→6,466으로 저장 환율 기준 계산이 유지됨을 확인했다.
- 미실행: 실제 iPhone/Safari·설치형 PWA 확인, `next build`(이 환경의 파일 삭제 가드), commit/push·운영 배포. 운영 DB·스키마·권한·의존성은 변경하지 않았다.

### Task 22 QA 환경과 운영 반영 (2026-10-19)

- 커밋·배포 전 확인을 위해 저장소 밖(`C:/Users/ryune/Rhojoonviet/qa/`, Git 미포함)에 QA 도구를 두었다. `/api/settings` 응답을 6초 지연시키는 로컬 프록시(3100 → 3000)로 "환율 수신 전" 구간을 결정적으로 재현하고, Edge CDP로 입력→환율 도착→KRW 갱신을 자동 확인한다. 앱 런타임 코드는 추가로 변경하지 않았다.
- 자동 확인 결과: 지연 구간에서 `조회 중`/KRW 빈 값/저장 비활성 → 지연 해제 후 KRW `2,578`(50,000 VND × 0.05155121)/`5.15 · 정상`/저장 활성. 사용자가 로컬 QA를 통과 확인하고 커밋·푸시·배포를 명시 승인했다.
- 커밋 `9c27bb4`(앱 3파일 + 이 작업 기록)를 `main`에 push했다. Quality CI run `39202208592` success(verify), Vercel production `rhojoonviet-fm1igcbrp` Ready·SHA 일치·별칭 `rhojoonviet.vercel.app`. 운영 읽기 전용 smoke: `/login` 200, 비인증 `/` → 307 `/login?next=%2F`, `/api/transactions` 401, `manifest.webmanifest` 200, `sw.js` 200.
- 운영 DB·스키마·권한·의존성·환경변수는 변경하지 않았다. 실제 iPhone/Safari·설치형 PWA 확인은 여전히 미실행이다.

### Task 23: 데이터 표시·저장 지연 개선 (2026-10-20, 로컬 구현·검증)

- 사용자 지적: 데이터가 표시되기까지, 그리고 저장이 끝나기까지 체감 대기가 길다. 개선 범위는 사용자가 P0(서버 왕복 축소)와 P1(저장 후 즉시 반영·재방문 즉시 표시)을 선택했다.
- 진단: Vercel 함수 리전이 `iad1`(미국 동부)인데 Supabase는 아시아에 있어 함수 왕복이 141~431ms였다. `/api/settings`는 환율 조회와 설정 조회를 직렬로 2회 왕복했고, 15분 캐시가 만료되면 외부 환율 API 호출·로그 INSERT·1,280행 보존 정리 DELETE까지 요청 안에서 기다려 1.9초까지 늘어났다. 저장은 중복 확인 SELECT → INSERT 후 화면이 다시 한 달치를 조회하고 그 응답을 기다렸다.
- P0: `vercel.json`에 `regions: ["sin1"]`을 추가해 함수를 Supabase와 가까운 리전에 둔다. `/api/settings`는 환율·설정 조회를 `Promise.all`로 동시에 보낸다. 보존 기간 정리(1,280행 DELETE)는 요청 경로에서 빼고 하루 한 번만 실행한다.
- P0 환율 최신성(최종): 사용자 요구는 "화면을 열 때마다 최신 환율을 받아오고, 받아오지 못하거나 2.5초를 넘길 때만 직전 환율로 먼저 응답"이었다. 그래서 **캐시 재사용 구간(기존 15분)을 없애고** 매 요청마다 외부 환율 API를 호출한다. 저장된 환율은 ① 외부 API 실패 ② `EXCHANGE_RATE_HEDGE_MS`(기본 2,500ms) 초과 두 경우의 폴백으로만 쓴다. 폴백으로 응답할 때는 진행 중인 조회를 `after()`로 응답 후까지 유지해 다음 요청이 새 환율을 쓰게 하고, `pendingRefresh`로 동시 요청의 중복 호출을 막는다. 정상 응답 경로에서는 캐시를 아예 읽지 않는다(왕복 1회 절약). `EXCHANGE_RATE_REFRESH_MIN_AGE_MINUTES`는 제거했다.
- 백그라운드 갱신의 의미: 응답을 마친 뒤 외부 API 결과를 `exchange_rate_logs`에 저장해 **다음 조회**가 그 값을 쓰게 하는 것이다. 저장 시점 환율을 거래에 함께 보관하고 과거 거래를 재계산하지 않는 규칙(D-014)은 그대로이므로, **이미 저장된 거래의 환율·KRW 금액은 절대 바뀌지 않는다**.
- P1: 저장 API의 사전 중복 SELECT를 제거하고 unique 위반(23505) 분기에서만 기존 행을 재조회한다. `lib/client/persistent-cache.ts`를 추가해 마지막으로 성공한 월 데이터를 localStorage(키 접두 `rhojoonviet.cache.v1:`, 24시간·최대 4건)에 두고, 재방문 시 네트워크 응답 전에 먼저 그린다. 저장·수정 성공 시 서버 응답을 `applyTransactionToCache`로 해당 월 캐시에 반영해 재조회를 기다리지 않고 화면을 갱신하고, 달력의 저장 완료 처리는 재조회를 기다리지 않는다(삭제는 서버 확인이 필요하므로 기존대로 대기). localStorage에 가계부 데이터가 남게 되므로, 로그아웃 시 이 캐시도 함께 삭제하도록 `logout-button`을 보강했다(기존에는 PWA 셸 캐시만 지웠다).
- 검증: `npm run lint` 0문제, `npx tsc --noEmit` 통과, `npm run test:domain` 54개 통과(캐시 병합·localStorage 재표시·로그아웃 캐시 삭제 테스트 추가), `npm run test:pwa` 통과. Edge CDP 자동 확인(`qa/verify-perf.mjs`): 월 총액 24,946,321 VND 기준선에서 재조회를 붙잡고 새로고침해도 저장소 데이터로 먼저 표시(806ms), 저장 시 재조회 2건이 보류된 상태에서 시트가 78ms에 닫히고 목록이 4→5행으로 즉시 갱신. 저장 API 왕복(`qa/verify-save-api.mjs`): 201 생성 → 같은 식별자 재전송 200·동일 id → 조회 1행 → 수정 200·반영 → 삭제 200·잔여 0행. Task 22의 늦은 환율 QA도 재통과(`조회 중` → KRW 2,573).
- 환율 최신성 확인(최종 동작): dev 서버에서 `/api/settings`를 3회 호출하자 `exchange_rate_logs`에 3행이 추가됐다(캐시 재사용 없이 매번 조회). `EXCHANGE_RATE_HEDGE_MS=1`로 지연 상한을 강제하면 즉시 응답하면서도 백그라운드 갱신이 계속 행을 기록했다. 실측 환율 로그 7일치: 43행, 하루 3~5개의 서로 다른 값, 변동 폭 약 0.4%/일. 외부 API 정상 응답은 0.3~0.8초.
- 미실행: `next build`(이 환경의 파일 삭제 가드), commit/push·운영 배포, 실제 iPhone/Safari·설치형 PWA 확인. 운영 DB 스키마·권한·의존성·환경변수는 변경하지 않았고, QA에서 만든 항목은 모두 삭제했다.

### Task 23 운영 반영 (2026-10-20)

- 사용자가 QA 체크리스트 A~F를 통과 확인하고 커밋·푸시·배포를 명시 승인했다.
- 커밋 `6b5a4de`(17파일)를 `main`에 push했다(`22773bb..6b5a4de`). Quality CI run `39377357460` success — Lint / Test and build / Audit 모두 통과해, 이 환경에서 실행할 수 없던 `next build`도 확인됐다.
- Vercel production `rhojoonviet-jfax5y33j` Ready(23초), 별칭 `rhojoonviet.vercel.app`. 빌드 출력에서 함수가 `[sin1]`로 표시돼 리전 변경이 반영됐음을 확인했다. GitHub deployment SHA도 `6b5a4de`와 일치한다.
- 운영 읽기 전용 smoke: `/login` 200, 비인증 `/` → 307, `/api/transactions` 401, `manifest.webmanifest` 200, `sw.js` 200. `/login` TTFB 0.72~1.36초(직전 기록 1.1~3.9초).
- 운영 DB·스키마·권한·의존성은 변경하지 않았다. `EXCHANGE_RATE_REFRESH_MIN_AGE_MINUTES`는 코드에서 제거했고, 운영 Vercel 환경변수에는 원래 설정돼 있지 않아 정리할 값이 없다. 새 `EXCHANGE_RATE_HEDGE_MS`는 코드 기본값(2,500ms)으로 동작한다.
- 남은 미검증: 실제 iPhone/Safari·설치형 PWA 확인.

### Task 24: 계산 탭 환율 새로고침 아이콘 (2026-10-20, 로컬 구현·검증)

- 사용자 요청: 계산 탭 `환율 상태` 아래에 새로고침 아이콘을 두고, 누르면 선택 통화와 USD 환율을 최신 값으로 갱신한다. 성공하면 아이콘 옆에 녹색 `갱신 완료`, 실패하면 적색 `갱신 실패`를 작게 표시했다가 1초 뒤 사라지게 한다.
- 구현: `AppSettingsProvider`에 `refreshRates()`를 추가했다. `/api/settings`를 `cache: "no-store"`로 다시 호출해 `ratesToKrw`·`rateStatus`를 갱신하며, 최초 로드와 같은 조회·변환 로직을 `fetchSettingsPayload()`·`toRatesToKrw()`로 분리해 두 경로가 같은 규칙을 쓰게 했다. 갱신 중에 다시 눌러도 진행 중인 요청을 공유하므로 중복 탭이 `갱신 실패`로 표시되지 않는다. 최초 조회(`loadingSettings`)와 수동 갱신(`refreshingRates`)을 분리해, 갱신 중에도 화면의 기존 환율 표시는 `조회 중`으로 바뀌지 않는다.
- 결과 판정: 외부 API 실패·지연으로 직전 환율을 대신 받은 경우까지 `갱신 완료`로 표시하면 "최신 환율"이라는 요구와 어긋난다. 그래서 폴백 응답에만 `stale: true`를 붙이고(`lib/fx/exchange-rate.ts`, `lib/fx/server-exchange-rate.ts`), 클라이언트는 `stale`이면 실패로 처리한다. 이 플래그는 표시용이며 거래에 저장하지 않는다.
- UI: `환율 상태` 박스 안, 라벨 아래 왼쪽에 아이콘 버튼을 두었다(사용자가 1차 구현의 박스 바깥 오른쪽 배치를 보고 박스 안 왼쪽으로 옮기도록 요청). 크기는 사용자 요청에 따라 1차 36×36px에서 80%인 29×29px(글리프 16→13px)로 줄였다. 갱신 중에는 `RefreshCw`가 회전하고(`motion-reduce`에서는 정지) 버튼이 비활성화된다. 아이콘은 왼쪽에 고정되고 상태 문구만 오른쪽에 나타났다 사라지므로 아이콘이 움직이지 않는다. 색은 12px 작은 글씨의 대비를 위해 기존 환차익/환손과 같은 `emerald-700`·`red-700`을 쓴다. 화면 낭독기를 위해 `role="status"` 영역을 항상 두고 문구만 바꾼다.
- 검증: `npm run lint` 0문제, `npx tsc --noEmit` 통과, `npm run test:domain` 54개 통과. Edge CDP 자동 확인(`qa/verify-rate-refresh.mjs`) 10개 항목 전부 통과 — 아이콘이 `환율 상태` 박스 안에 있음(`insideBox=true`), 클릭 시 `/api/settings` 1회 재요청, 응답 `stale=false`·`정상`일 때 `갱신 완료`(emerald-700) 948ms 표시 후 사라짐, 요청을 강제 실패시키면 `갱신 실패`(red-700) 950ms 표시 후 사라짐, 두 경우 모두 기존 환율 표시 유지. 스크린샷은 `qa/rate-refresh-success.png`, `qa/rate-refresh-fail.png`.
- 참고: 헤드리스 브라우저에서는 PWA 설치 안내가 화면을 덮어 아이콘 클릭이 막히므로 QA 스크립트가 먼저 `나중에`를 눌러 닫는다. 실제 사용에서도 설치 안내가 떠 있으면 먼저 닫아야 한다.
- 미실행: `next build`(이 환경의 파일 삭제 가드), 실제 iPhone/Safari·설치형 PWA 확인, commit/push·운영 배포. 운영 DB·스키마·권한·의존성·환경변수는 변경하지 않았다.

### Task 24 운영 반영 (2026-10-21)

- 사용자가 로컬 확인 후 아이콘 크기를 1차 36×36px에서 80%(29×29px, 글리프 13px)로 줄이도록 요청했고, 그 상태로 커밋·푸시·배포를 명시 승인했다.
- 커밋 `8494c70`(8파일: 앱 5, 문서 3)을 `main`에 push했다(`cd28fe2..8494c70`). Quality CI run `39555629299` success — Lint / Test and build / Audit 모두 통과해, 이 환경에서 실행할 수 없던 `next build`도 확인됐다.
- Vercel production `rhojoonviet-8latys1yw` Ready(30초). GitHub deployment SHA도 `8494c70`과 일치한다. `vercel.json`은 변경하지 않아 함수 리전은 `sin1` 그대로다.
- 운영 읽기 전용 smoke: `/login` 200, 비인증 `/` → 307, `/api/transactions` 401, `manifest.webmanifest` 200, `sw.js` 200. `/login` TTFB 0.60초.
- 운영 DB·스키마·권한·의존성·환경변수는 변경하지 않았다. 남은 미검증: 실제 iPhone/Safari·설치형 PWA에서의 터치 크기(29px) 체감.

### Task 25: Next.js 16.4.3 보안 업그레이드 (2026-10-30, 로컬 구현·검증)

- 배경: 2026-10-22 공개된 Next.js 권고 3건(GHSA-2464-fhr4-w9xw, GHSA-p3m5-59mp-jv5r, GHSA-673q-mjm6-r5xr)이 `next@16.3.8`에 해당해 main CI(run `40992977423`)가 `npm audit --omit=dev`에서 실패했다. 앱 코드는 `next/image`·Server Actions·`"use cache"`를 쓰지 않아 실제 노출은 작았지만, 품질 게이트가 계속 실패하는 상태를 해소한다.
- 범위: `next`와 `eslint-config-next`를 `16.3.8` → `16.4.3`(정확한 버전 고정)으로 올리고 `package-lock.json`을 갱신한다. 앱 코드·설정은 변경하지 않는다.
- 완료 기준: `npm run verify:isolated` 통과, `npm audit --omit=dev` 0건.
- 검증: `npm run verify:isolated` 통과(lint, 도메인 54개, PWA 문법, Next.js 16.4.3 build, 인증 설정, Origin 47개, route 11개). `npm audit --omit=dev` 0건.
- 참고: 전체 `npm audit`에는 개발 의존성 `zod@4.4.3`(eslint-config-next → eslint-plugin-react-hooks 경유) high 1건이 남는다. 운영 번들에 포함되지 않고 CI 게이트(`--omit=dev`) 대상이 아니므로 이번 범위에서 제외했다.
- 미실행: commit/push·운영 배포, 실제 iPhone/Safari·설치형 PWA 확인. 운영 DB·스키마·권한·환경변수는 변경하지 않았다.

### Task 26: 소비 입력·확인 UX 개선 U2~U8 (2026-10-30, 로컬 구현·검증)

- 사용자 승인 범위: 2026-10-30 UX 제안 U2~U8. U1(소비 추가 버튼)은 설명 후 별도 확인 대상이라 제외했다.
- U2 카테고리 칩: 입력·수정 시트의 카테고리 드롭다운을 6개 칩(`components/ui/category-chips.tsx`, `aria-pressed`)으로 바꿨다. 한 줄 배치라 시트 높이는 그대로이고, 390px 폭에서 칩 최소 폭 54.7px.
- U3 금액 칸 자동 포커스: 소비 입력 시트를 열면 닫기 버튼 대신 금액 칸에 포커스를 둔다(`useModalDialogFocus`에 포커스 대상 타입 인자 추가). iPhone Safari는 사용자 탭 밖의 포커스로 키보드를 띄우지 않을 수 있어 실기기 확인이 필요하다.
- U4 글자 크기: 달력 일별 금액 9→10px, `오늘` 배지 8→10px. 달력 칸 폭(390px 기준 약 41px) 때문에 금액은 10px로 제한했다. 하단 탭 이름·월 선택칸은 아래 "발견 사항" 때문에 클래스 변경이 효과가 없어 되돌렸다.
- U5 날짜 표기: `lib/calendar/date.ts`에 `formatDateLabel`(예: `10월 30일 (금)`, 다른 해는 연도 표시, 잘못된 값은 원문)을 추가하고 입력·수정 시트 제목, 달력 선택 날짜, 삭제 확인에 적용했다.
- U6 삭제 확인: 거래·전기 기록 삭제의 `window.confirm`을 앱 안 확인창(`components/ui/confirm-dialog.tsx`, `role="alertdialog"`)으로 바꿨다. 날짜·카테고리·금액·메모(전기는 날짜·계량기 값)를 보여주고 기본 포커스는 `취소`다. hard delete 정책(D-024)은 그대로다.
- U7 설정 탭: `메모 검색` 섹션을 Excel 다운로드/업로드 위로 옮겼다. 탭 구조·기능은 변경하지 않았다.
- U8 메모 상한: `MEMO_MAX_LENGTH = 200`(`types/transactions.ts`)을 입력·수정 시트에 `maxLength`와 글자 수 표시로 적용했다(`components/ui/memo-field.tsx`). 2026-10-19 백업 기준 기존 메모 1,165건 중 최장 26자라 기존 데이터에 영향이 없다. 서버 측 상한은 별도 작업(리뷰 S06)으로 남긴다.
- 발견 사항(미수정): `app/globals.css`의 `button, input, select, textarea { font: inherit; }`가 Tailwind 계층(@layer) 밖에 있어 모든 버튼·입력칸의 글자 크기·굵기 클래스(`text-sm`, `font-semibold` 등)를 덮어쓴다. 실제로 버튼은 모두 16px·보통 굵기로 표시된다(브라우저 계산값 확인). 고치면 앱 전체 버튼 모양이 바뀌므로 사용자 확인 후 별도 작업으로 다룬다.
- 검증: `npm run lint` 0문제, `npx tsc --noEmit` 통과, `npm run verify:isolated` 통과(도메인 테스트 55개 — `formatDateLabel` 테스트 추가). 로컬 dev + 헤드리스 Edge(390×844) 자동 확인 16개 항목 통과: 달력 금액 10px·잘림 0건, 시트 제목 형식, 금액 칸 포커스, 칩 6개 한 줄·탭 1번 변경, 메모 200자·`0/200`, 삭제 확인창 내용·기본 포커스·취소 시 시트 유지, 설정 탭 순서. 확인 스크립트는 GET이 아닌 `/api` 요청을 브라우저 단계에서 모두 차단했고 차단 0건(운영 DB 쓰기 없음).
- 미실행: 실제 iPhone/Safari·설치형 PWA·VoiceOver 확인, 전기 탭 삭제 확인창의 브라우저 확인(코드·타입 검증만), commit/push·운영 배포.
- 후속(2026-10-30): `next dev`가 AGENTS.md에 안내 블록을 자동으로 넣지 않도록 `next.config.ts`에 `agentRules: false`를 추가했다(사용자 승인). `npm run dev` 실행 후 AGENTS.md 변경 없음을 확인했다.

### Task 27: 버튼·입력칸 글자 크기 클래스 적용 (2026-10-30, 로컬 구현·검증)

- 배경: Task 26 발견 사항. `app/globals.css`의 `button, input, select, textarea { font: inherit; }`가 Tailwind 계층 밖에 있어 모든 버튼·입력칸이 16px·보통 굵기로 표시됐다.
- 범위: 해당 규칙을 `@layer base` 안으로 옮겨 Tailwind 클래스가 우선하게 한다. 사용자 승인에 따라 하단 탭 이름은 설계값 10px 대신 11px로 키운다(`components/tabs/bottom-tab-nav.tsx`).
- 완료 기준: 버튼 계산 글자 크기가 클래스 값과 일치, `npm run verify:isolated` 통과.
- 검증: 로컬 dev + 헤드리스 Edge(390×844)로 달력·입력 시트·분석·계산·전기·설정 6개 화면 수정 전후 스크린샷을 비교했다(사용자 확인). 하단 탭 이름 계산값 16px → 10px(이후 11px로 변경). GET이 아닌 `/api` 요청 차단 0건. `npm run verify:isolated` 통과.
- 발견 사항(미수정): 전기 탭은 환율 도착 전 `ratesToKrw[currency] ?? "1"`(`components/electric/electric-view.tsx`)로 계산해 잠깐 KRW 금액을 VND로 표시한다(스크린샷에서 1,436,908 VND 대신 74,543 VND). 저장 데이터는 영향 없음. 다음 작업 후보.
- 미실행: 실제 iPhone/Safari·설치형 PWA 확인.

### Task 27 운영 반영 (2026-10-30)

- 사용자 승인으로 커밋 5개(`c49e474`, `14b3af9`, `6d6a876`, `ee33fd2`, `0081af6`)를 `main`에 push했다(`f9cf8c3..0081af6`). Quality CI run `41008634383` success(이전 audit 실패 해소).
- Vercel production Ready(39초), GitHub deployment SHA `0081af6` 일치.
- 운영 읽기 전용 smoke: `/login` 200, 비인증 `/` 307, `/api/transactions` 401, `manifest.webmanifest` 200, `sw.js` 200.
- 운영 DB·스키마·권한·환경변수 변경 없음.

### Task 28: 전기 금액 표시·API 입력 검증·서버 메모 상한 (2026-10-30, 로컬 구현·검증)

- 범위(사용자 승인 1~3번 묶음):
  1. 전기 탭: 환율 도착 전에는 금액을 `—`로 표시한다(`ratesToKrw[currency] ?? "1"` 폴백과 변환 실패 시 KRW 원값 폴백 제거).
  2. API 입력 검증: 공통 모듈 `lib/validation/input.ts`(`isIsoDate`, `isUuid`, `validateMemo`, `readJsonObject`)를 추가했다. 깨진 JSON·객체가 아닌 본문(`null`, 배열 등)은 500 대신 400으로 응답한다(거래 POST/PATCH, 전기 POST/PATCH, 오프라인 동기화, 로그인, 설정). 거래·전기 PATCH/DELETE는 ID가 UUID 형식이 아니면 400. 전기 POST/PATCH는 문자열이 아닌 계량기 값·환율을 400으로 거른다. 6곳에 복사돼 있던 날짜 검사 함수를 공통 모듈 하나로 모았다(`lib/electric/calculations.ts`는 재수출).
  3. 서버 메모 상한: 거래 POST/PATCH, 오프라인 동기화, Excel 가져오기에서 메모 200자(`MEMO_MAX_LENGTH`, 입력칸 `maxLength`와 같은 UTF-16 길이) 초과를 거른다. 2026-10-30 백업 기준 메모 1,209건 중 최장 26자라 기존 데이터 수정에 영향이 없다.
- 함께 반영: `scripts/backup-supabase.mjs`에 `app_settings` 테이블을 추가하고, 1,000행 단위로 나눠 읽을 때 행이 빠지거나 겹치지 않도록 `id` 순서로 읽게 했다. 수정본으로 2026-10-30 백업(거래 1,221, 전기 85, 환율 1,418, 설정 1행, id 중복 0건)을 만들었다(DB 읽기만).
- 완료 기준: `npm run verify:isolated` 통과, 새 도메인·route 테스트 통과.
- 검증: `npm run verify:isolated` 통과 — lint, 도메인 56개(공통 검증 함수·오프라인 메모 상한 테스트 추가), PWA 문법, build, 인증 설정, Origin 47개, route 24개(기존 11개 → 깨진 JSON·배열/null 본문·잘못된 ID·메모 201자·숫자 계량기 값 등 13개 추가). `npx tsc --noEmit`·eslint 0문제.
- 미실행: 전기 탭 `—` 표시의 브라우저 확인(코드·타입 검증만), 실제 iPhone/Safari·설치형 PWA 확인, commit/push·운영 배포.

### Task 29: 분석 조회 기간 제한·페이지 읽기 (2026-10-30, 로컬 구현·검증)

- 배경: `app/api/transactions/analytics/route.ts`가 한 번에 읽어 Supabase 기본 최대 1,000행에서 잘릴 수 있었다. 2026-10-30 백업 기준 거래 1,221건(2026-03~10), 월 최대 250건이다. 분석 화면은 한 달(최대 31일)만 요청하므로 현재 화면 결과는 잘리지 않았지만, API는 기간 제한이 없어 넓은 범위를 요청하면 조용히 잘린 결과를 돌려줬다.
- 범위: 조회 기간을 최대 31일로 제한(초과 시 400)하고, 1,000행 단위 페이지 읽기(정렬 `spent_date`·`created_at`·`id`, 전체 건수·중복 ID 확인)로 바꾼다. 화면 코드·응답 형식은 바꾸지 않는다.
- 완료 기준: `npm run verify:isolated` 통과, 31일 초과 요청 400 route 테스트 추가.
- 검증: `npm run verify:isolated` 통과(exit 0) — lint, 도메인 56개, PWA 문법, build, 인증 설정, Origin 47개, route 25개(31일 초과 400 테스트 1개 추가).
- 참고: `app/api/transactions/calendar/route.ts`도 한 달 범위를 한 번에 읽는다. 월 최대 250건이라 지금은 잘리지 않지만, 한 달 1,000건을 넘으면 같은 문제가 생긴다. 이번 범위에서 제외했다.
- 미실행: 1,000행을 넘는 실제 페이지 읽기 확인(테스트 서버에 DB가 없어 코드 검증만 함), commit/push·운영 배포. 운영 DB·스키마·권한·의존성·환경변수는 변경하지 않았다.

### Task 30: GitHub Actions v7 업데이트·Dependabot 설정 (2026-10-30, 로컬 구현)

- 배경: CI 로그에 `actions/checkout@v4`·`actions/setup-node@v4`의 Node 20 지원 종료 경고가 떴다. 2026-10-30 기준 두 액션의 최신 메이저는 v7(checkout v7.0.1, setup-node v7.1.0)이다.
- 범위: `.github/workflows/quality.yml`의 두 액션을 v7로 올리고, `.github/dependabot.yml`로 GitHub Actions 버전만 매월 자동 PR(최대 2개)을 받게 한다. npm 의존성 변경은 승인 대상이라 Dependabot에서 제외했다.
- 판단: v5~v7의 주요 변경(Node 24 런타임, 자격 증명 저장 위치, setup-node 자동 캐시)은 `cache: npm`을 명시한 이 워크플로에 영향이 없다. `ubuntu-latest`는 Ubuntu 26 전환(2026-10-19) 이후 CI가 계속 성공해 그대로 둔다.
- 완료 기준: push 후 Quality CI 성공, Node 20 경고 사라짐.
- 미실행: CI 실행(push 필요). 앱 코드·운영 DB·의존성·환경변수는 변경하지 않았다.
- push 후 확인(2026-10-30, `aa8e9da`): Quality CI run `41015725889` success, Node 20 경고 annotation 없음(남은 annotation은 `ubuntu-latest` Ubuntu 26 전환 안내 notice 1건). Dependabot Updates 실행 2건 success.

### Task 31: `set_updated_at` search_path 고정 (2026-10-30, migration 작성)

- 배경: Supabase advisor `function_search_path_mutable`(WARN) — `public.set_updated_at`에 search_path가 없다. advisor 결과는 이 1건뿐이다.
- 범위: `supabase/migrations/20261030000000_pin_set_updated_at_search_path.sql`에서 `alter function ... set search_path = ''`. 본문은 `now()`(pg_catalog)만 호출해 동작이 바뀌지 않고, `ALTER FUNCTION`이라 기존 실행 권한(service_role)은 유지된다.
- 백업: `../Backups/20261030T063753.760Z`(거래 1,221, 전기 85, 환율 1,418, 설정 1).
- 확인: `supabase db push --linked --dry-run`에서 이 migration 1건만 적용 대상.
- 완료 기준: 운영 적용 후 advisor 경고 0건, `node scripts/supabase-access-smoke-test.mjs` 통과.
- 운영 적용(2026-10-30): 자동 권한 검사가 차단해 사용자가 직접 `supabase db push --linked`를 실행했다. 적용 후 `migration list`에서 local·remote 일치, `db advisors --linked` 결과 0건, `node scripts/supabase-access-smoke-test.mjs` 통과(익명 접근 거부 42501, service_role 조회·RPC 정상).
- 미실행: `updated_at` 트리거 동작 확인(운영 DB 쓰기가 필요해 하지 않음, 함수 본문은 변경 없음), commit/push.
- 트리거 확인(2026-10-30, 사용자 승인): 최근 거래 1건(`1aea1045…`)에 `memo`를 같은 값으로 다시 저장하는 무변경 UPDATE를 실행했다. 바뀐 열은 `updated_at` 하나뿐이다(03:03:56 → 06:50:08 UTC). 세 테이블이 같은 함수를 쓰므로 search_path 고정 후에도 정상이다.
- 배포 확인(`aa8e9da`): Vercel Production 배포 success·SHA 일치. 운영 읽기 전용 smoke: `/login` 200, 비인증 `/` 307, `/api/transactions` 401, `manifest.webmanifest` 200, `sw.js` 200.

### iPhone 실기기 확인 — 소비 입력 시트 (2026-10-30, 사용자 확인)

- 대상: 운영 `82be497`. 사용자가 iPhone에서 확인했다(Safari·설치형 PWA 구분은 기록되지 않음).
- 통과: 카테고리 칩(U2), 시트 제목 날짜 형식(U5), 메모 200자·글자 수(U8), 환율 늦게 도착 시 `조회 중` → KRW 자동 반영(Task 22), 거래·전기 삭제 확인창(U6).
- 부분 통과 — U3 키보드 자동 표시: 시트를 열면 금액 칸에 커서는 있지만 숫자 키보드는 뜨지 않는다. 금액 칸을 누르면 뜬다. iOS는 사용자 탭 처리 안에서 동기로 호출한 `focus()`에만 키보드를 띄우는데, 지금은 시트가 그려진 뒤 포커스를 옮기기 때문으로 보인다.
- 문제 — 키보드가 올라오면 저장 버튼이 키보드에 가려진다. 시트 안 스크롤로는 닿을 수 있다. iOS는 키보드가 올라와도 레이아웃 높이(`dvh`)를 줄이지 않는데, 시트 높이를 키보드에 맞추는 처리(`visualViewport`)가 없다.
- 추가 확인(사용자): 화면 표시(하단 탭 11px·홈 바 겹침, 달력 10px, 계산 탭 29px 아이콘, 전기 탭 `—`)와 PWA 전용 항목(설치·당겨서 새로고침·로그인 유지·오프라인) 통과. VoiceOver는 사용자 결정으로 확인하지 않는다.
- 후속: U3는 Task 32에서 수정. 키보드에 저장 버튼이 가려지는 문제는 현재 큰 불편이 없어 보류한다. 수정안 스크린샷을 사용자가 확인한 뒤 진행한다.

### Task 32: iPhone 소비 입력 시트 키보드 자동 표시 (2026-10-30)

- 배경: 위 실기기 확인에서 시트를 열면 금액 칸에 커서는 있지만 키보드가 뜨지 않았다. 시트는 두 번 탭 후 80ms 타이머나 길게 누르기(550ms) 타이머로 열리고, 포커스도 그 뒤 `requestAnimationFrame`에서 준다. 둘 다 탭 처리 밖이라 iOS가 키보드를 띄우지 않는다.
- 범위:
  - `lib/client/keyboard-proxy.ts`: 두 번 탭을 인식한 `pointerup` 처리 안에서 보이지 않는 임시 입력칸(`inputmode=decimal`, 16px, `aria-hidden`, `tabIndex=-1`)에 포커스를 줘 키보드를 먼저 띄운다.
  - `useModalDialogFocus`: 금액 칸으로 포커스를 넘긴 뒤 임시 입력칸을 지운다. 닫을 때 임시 입력칸으로 포커스를 되돌리지 않는다.
  - 길게 누르기로 열린 경우: 손을 떼는 `pointerup` 처리 안에서 금액 칸에 직접 포커스를 준다.
  - 예약된 열기가 취소되거나 달력이 사라지면 임시 입력칸을 지운다.
  - 마우스·키보드로 여는 경로와 수정 시트는 바꾸지 않는다.
- 완료 기준: `npm run verify:isolated` 통과, 새 도메인 테스트 통과, iPhone에서 두 번 탭·길게 누르기 모두 키보드 자동 표시(사용자 QA).
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 57개(임시 입력칸 생성·포커스·중복 방지·제거 테스트 추가), PWA 문법, build, 인증 설정, Origin 47개, route 25개 통과.
- 미실행: iOS 키보드 동작은 헤드리스 브라우저로 재현할 수 없어 iPhone 사용자 QA로 확인한다.
- 1차 배포(`fd88b1c`, `dbd57fa`): Quality CI run `41019393368` success, Vercel Production success·SHA 일치, 운영 smoke 5개 통과.
- 1차 사용자 QA(iPhone):
  - Safari 두 번 탭: 키보드가 뜨지 않음.
  - Safari 길게 누르기: 키보드는 뜨지만 금액 칸에 커서가 없어 바로 입력되지 않음.
  - PWA 두 번 탭: 커서가 있고 바로 입력됨.
- 원인 분석:
  - 길게 누르기: 손을 떼면 브라우저가 click을 만든다. 그 click이 이미 열린 시트(손가락 아래 칸)로 가서 금액 칸의 포커스를 가져간다.
  - 헤드리스 Edge 터치 재현(`qa/verify-quick-add-focus.mjs`)에서 같은 증상을 확인했다. 1차 코드는 touchend 직후 금액 칸에 포커스가 있다가 click 1회 뒤 400ms 시점에 포커스를 잃었다(8/14).
  - Safari 두 번 탭: `pointerup` 안의 포커스를 Safari 탭이 사용자 동작으로 인정하지 않은 것으로 보인다. 앱의 클립보드 복사(`calculator-amount-input.tsx`)도 같은 이유로 `touchend`를 쓴다.
- 2차 수정:
  - `pointerup`에서 두 번 탭·길게 누르기를 인식해 두고, 이어지는 `touchend` 처리 안에서 처리한다. 두 번 탭은 `flushSync`로 시트를 즉시 그린다. 두 경우 모두 금액 칸에 직접 포커스를 주고 `preventDefault()`로 뒤따르는 click을 막는다.
  - 80ms 타이머는 touchend가 오지 않는 입력 장치용으로만 남긴다.
  - 임시 입력칸(`lib/client/keyboard-proxy.ts`)과 그 테스트, `useModalDialogFocus` 변경은 되돌렸다.
- 2차 검증:
  - `npm run verify:isolated` exit 0: lint, 도메인 56개, PWA 문법, build, 인증 설정, Origin 47개, route 25개.
  - 헤드리스 Edge 터치 재현 14/14. touchend 안에서 시트 열림·금액 칸 포커스·기본 동작 차단, 400ms 뒤 포커스 유지, 길게 누르기 뒤 click 0회, 한 번 탭은 시트를 열지 않고 기본 동작도 막지 않음을 확인했다. GET이 아닌 `/api` 요청은 0건이었다.
- 미실행: iPhone Safari·PWA 키보드 표시(사용자 QA), commit/push·운영 배포.
- 2차 배포(`6ca121c`, `d2f4eac`): Quality CI success, Vercel Production success·SHA 일치, 운영 smoke 5개 통과.
- 2차 사용자 QA(iPhone·PC):
  - Safari 두 번 탭: 키보드가 뜨지 않음. 길게 누르기: 키보드는 뜨지만 커서 없음(1차와 같음).
  - PWA 두 번 탭: 키보드가 뜨지 않음(1차보다 회귀). 길게 누르기: 키보드는 뜨지만 커서 없음.
  - Windows Chrome PWA 두 번 클릭: 커서 있음.
- 2차 판단: 헤드리스 터치 재현(14/14)은 iOS 키보드 동작을 증명하지 못한다. 실기기 근거 없이 2차 가설을 배포한 것이 잘못이었다.

### Task 32 3차: 1차 터치 처리 복원·임시 키보드 진단 패널 (2026-10-30, 로컬 구현·검증)

- 배경: 2차는 1차보다 나쁘다(PWA 두 번 탭 회귀). 원인을 추측으로 고치지 않고 iPhone에서 이벤트 기록을 받아 근거를 만든다.
- 범위:
  - 1차(`dbd57fa`) 터치 처리 복원: `calendar-view.tsx`, `use-modal-dialog-focus.ts`, `lib/client/keyboard-proxy.ts`와 그 도메인 테스트.
  - 임시 진단 도구 `lib/client/keyboard-debug.ts`, `components/ui/keyboard-debug-panel.tsx`:
    - 켤 때만 window에 수동(passive) 리스너를 달아 `pointerdown/up/cancel`, `touchstart/end/cancel`, `click`, `dblclick`, `contextmenu`, `focusin/out`의 순서·시각, 앱 처리 전후 포커스, 기본 동작 차단 여부를 기록한다.
    - `visualViewport` 높이 변화(키보드 표시 신호)를 기록한다.
    - 앱이 포커스를 주는 지점(`focus proxy`, `open sheet`, `focus amount`, `dialog focus`)에 어느 이벤트 처리 안이었는지(`window.event`)와 `userActivation`을 남긴다.
    - 켜기: 주소 `?kbdebug=1` 또는 설정 탭 "키보드 진단 (임시)" 버튼(홈 화면 앱은 주소창이 없음). 기기 localStorage `rhojoonviet.kbdebug`에 저장, `?kbdebug=0`·끄기 버튼으로 해제.
    - 패널: 화면 위쪽, 접기·복사·지우기·끄기. 날짜 칸은 날짜만 기록하고 금액·메모·입력값은 기록하지 않는다.
  - 원인을 고친 뒤 진단 도구와 설정 탭 버튼은 지운다.
- 완료 기준: `npm run verify:isolated` 통과, 진단 패널 헤드리스 확인 통과, 배포 후 사용자가 iPhone Safari·PWA 기록을 복사해 전달.
- 검증:
  - `npm run verify:isolated` exit 0: lint, 도메인 58개(진단 플래그·대상 설명·기록 형식·꺼짐 상태 테스트 추가), PWA 문법, build, 인증 설정, Origin 47개, route 25개.
  - 헤드리스 Edge(`qa/verify-keyboard-debug-panel.mjs`, 저장소 밖) 20/20: `?kbdebug=1`로 켜짐·저장, 두 번 탭·길게 누르기 기록, 시트 정상 열림, 금액·라벨 문구 미기록, 플래그 없이 재방문 시 유지, 끄기 시 사라짐·저장값 삭제, GET이 아닌 `/api` 요청 0건.
  - 참고(Chromium 헤드리스, iOS 아님): 길게 누르기 뒤 `click`이 시트(`div`)로 가고 금액 칸 포커스가 `body`로 빠졌다. 두 번 탭은 `touchend` 뒤 날짜 버튼이 포커스를 가져가 임시 입력칸이 포커스를 잃고, `dblclick`에서 시트가 열렸다. iOS에서도 같은지는 실기기 기록으로 확인한다.
- 미실행: iPhone Safari·PWA 기록 수집(사용자), 길게 누르기 커서 수정(기록 확보 후).
- 3차 배포(`618af17`, `f5f9537`): Quality CI run `41029864949` success, Vercel Production Ready·SHA 일치, 운영 smoke 5개 통과.

### Task 32 4차: iPhone 진단 기록 기반 포커스 수정 (2026-10-30, 로컬 구현·검증)

- 3차 사용자 QA(iPhone iOS 18.7, Safari·PWA 결과 같음):
  - 두 번 탭: 키보드가 뜨지 않음.
  - 길게 누르기: 키보드는 뜨지만 숫자를 눌러도 금액 칸에 입력되지 않음. 키보드는 그대로 있음.
- 진단 기록 근거:
  - 두 번 탭: 두 번째 `pointerup` 안에서 임시 입력칸 포커스(`ua=active`) → `touchend` 뒤 7~35ms에 iOS가 `focusout`(손가락이 입력칸이 아닌 곳에서 떨어짐). 키보드 높이 변화 없음. 시트는 `dblclick` 안에서 열리지만(`ua=active`) 금액 칸 포커스는 rAF(탭 처리 밖)에서 들어가 키보드가 뜨지 않음.
  - 길게 누르기: 누르는 동안 550ms 타이머로 시트가 열리고 rAF에서 금액 칸에 키보드 없이 포커스. 손을 뗄 때 `pointerup` 안에서 다시 `focus()`했지만 이미 포커스가 있어 `focusin`이 없음. 키보드 높이는 줄었지만(793→423) 입력이 연결되지 않음.
  - iOS는 두 번 탭에서 `pointerup` 뒤 26~48ms에 `dblclick`을 보냈다.
- 범위:
  - 두 번 탭: `dblclick` 처리 안에서 `flushSync`로 시트를 즉시 그리고 같은 처리 안에서 금액 칸에 포커스. 예비 타이머(dblclick이 없는 기기용)는 80ms → 250ms.
  - 길게 누르기: 누르는 동안 연 시트는 자동 포커스하지 않음(`autoFocus=false`), 손을 뗄 때 처음 포커스.
  - `focusQuickAddAmount`: 이미 포커스가 있으면 `blur()` 후 다시 `focus()`.
  - `useModalDialogFocus`: `autoFocus` 옵션 추가, 여는 쪽이 이미 대화상자 안에 포커스를 줬으면 다시 주지 않음. 다른 대화상자는 기본값이라 동작이 같다.
  - 진단 패널은 실기기 확인이 끝날 때까지 유지.
- 완료 기준: `npm run verify:isolated` 통과, 헤드리스 확인 통과, iPhone Safari·PWA에서 두 번 탭·길게 누르기 모두 키보드가 뜨고 바로 입력됨(사용자 QA).
- 검증:
  - `npm run verify:isolated` exit 0: lint, 도메인 58개, PWA 문법, build, 인증 설정, Origin 47개, route 25개.
  - 헤드리스 Edge(`qa/verify-keyboard-debug-panel.mjs`) 22/22: 두 번 탭은 `open sheet in=dblclick`·`focus amount in=dblclick`이고 뒤이은 자동 포커스 없음, 길게 누르기는 누르는 동안 자동 포커스 없이 손을 뗄 때 `focusin` 후 `focus amount in=pointerup`, GET이 아닌 `/api` 요청 0건.
- 미실행: iPhone 키보드·입력 확인(사용자 QA). 헤드리스 결과는 iOS 키보드 동작을 증명하지 않는다.
- 4차 배포(`424a7fa`, `e6ff82e`): Quality CI run `41042755166` success, Vercel Production success, 운영 smoke 5개 통과.
- 4차 사용자 QA(iPhone Safari·PWA, 2026-10-30): 두 번 탭·길게 누르기 모두 키보드가 뜨고 금액 칸에 바로 입력됨. **Task 32 완료.**

### Task 32 마무리: 임시 키보드 진단 도구 제거 (2026-10-30, 로컬 구현·검증)

- 범위: `lib/client/keyboard-debug.ts`, `components/ui/keyboard-debug-panel.tsx`, 설정 탭 "키보드 진단 (임시)" 항목, `app-shell.tsx`의 패널, `calendar-view.tsx`·`use-modal-dialog-focus.ts`·`keyboard-proxy.ts`의 기록 호출, 진단 도메인 테스트 1개 제거. 4차 포커스 수정은 그대로 둔다.
- 완료 기준: `npm run verify:isolated` 통과, 진단 관련 참조 0건, 설정 탭·앱 화면 틀이 패널 추가 전(`d2f4eac`)과 같음.
- 검증: `npm run verify:isolated` exit 0: lint, 도메인 57개, PWA 문법, build, 인증 설정, Origin 47개, route 25개. `app-shell.tsx`·`database-view.tsx`는 `d2f4eac`와 차이 없음.
- 참고: 진단을 켰던 기기에는 localStorage `rhojoonviet.kbdebug` 값이 남지만 읽는 코드가 없어 영향이 없다.

### Task 32 마무리 배포 확인 (2026-10-30)

- `9738e77`, `50a9bcc` 배포: Quality CI run `41043535627` success, Vercel Production success·SHA 일치, 운영 smoke 5개 통과.

### Task 33: 키보드가 소비 입력·수정 시트의 저장 버튼을 가리는 문제 (2026-10-30)

- 문제: 시트가 화면 아래에 붙어 있고 iPhone은 키보드가 열려도 화면 높이를 줄이지 않아, 키보드가 시트 아래쪽을 덮는다. 헤드리스 실측(390×844, 모의 키보드 300px): 소비 입력 시트 282~844px, 키보드 윗선 544px → 소비일자·메모·환율 상태·저장/취소가 가려짐. 시트 내용 높이 = 시트 높이라 스크롤로도 올릴 수 없다. 소비 수정 시트는 버튼이 이미 아래 고정이지만 시트 전체가 키보드 뒤에 있어 같은 문제다.
- 범위:
  - 키보드가 열리면 시트 영역(오버레이)을 `visualViewport`의 보이는 영역에 맞춘다. 키보드가 닫혀 있거나 확대 중이면 지금과 같다.
  - 소비 입력 시트: 머리말 고정, 가운데(금액~환율 상태) 스크롤, 저장/취소 줄 아래 고정. 포커스된 칸이 가려지지 않게 스크롤한다(소비 수정 시트와 같은 방식, 공통 함수로 분리).
  - 소비 수정 시트: 같은 오버레이 맞춤 적용.
- 완료 기준: `npm run verify:isolated` 통과, 헤드리스 모의 키보드 화면에서 두 시트 모두 저장 버튼이 키보드 위에 보임, 키보드가 없을 때 화면이 이전과 같음. iPhone Safari·PWA 확인은 사용자 QA.
- 구현:
  - `components/ui/use-keyboard-viewport.ts`(신규): `visualViewport` 기준으로 화면 아래가 120px 이상 가려지면 키보드로 보고, 오버레이 위치를 보이는 영역(`top`·`height`)에 맞춘다. 확대 중이거나 키보드가 없으면 값을 주지 않아 기존 CSS 그대로다.
  - `components/ui/use-keep-focused-field-visible.ts`(신규): 소비 수정 시트에 있던 "포커스 칸 보이게 스크롤" 함수를 공통으로 옮김.
  - 소비 입력 시트: 머리말·스크롤 영역·저장/취소 줄(저장 결과 메시지 포함)로 나눔. 키보드가 열려 있으면 아래 안전 영역 여백을 줄인다.
  - 소비 수정 시트: 오버레이 맞춤과 같은 여백 처리만 추가(구조는 이미 버튼 아래 고정).
- 검증:
  - `npm run verify:isolated` exit 0: lint, 도메인 57개, PWA 문법, build, 인증 설정, Origin 47개, route 25개.
  - 헤드리스 Edge(`qa/verify-keyboard-sheets.mjs`, 390×844, 가짜 `visualViewport` + 모의 키보드 300px) 17/17: 키보드가 없을 때 두 시트 위치·소비 입력 시트 높이(562px)가 이전과 같음, 키보드가 열리면 두 시트가 키보드 윗선(544px)에서 끝나고 저장 버튼(488~532px)·금액 칸·메모 칸이 보임, 키보드를 닫으면 원래 위치, GET이 아닌 `/api` 요청 0건.
- 미실행: iPhone Safari·PWA 실기기 확인(사용자 QA). 헤드리스 결과는 iOS 키보드 높이 변화 시점·화면 이동 동작을 증명하지 않는다.
- 배포(`8f3b74e`, `806ed89`): Quality CI run `41046335767` success, Vercel Production success·SHA 일치, 운영 smoke 5개 통과.
- 사용자 실기기 화면(iPhone, 2026-10-30): 두 번 탭·길게 누르기 모두 저장/취소 버튼이 키보드 위에 보임.

### Task 34: iPhone 키보드 ∨(다음 칸) 버튼 — 두 번 탭에서 꺼짐, 날짜 칸 건너뛰기 (2026-10-30)

- 문제(사용자 실기기 화면): 소비 입력 시트를 두 번 탭으로 열면 키보드 위 ∨ 버튼이 꺼져 있고, 길게 누르기로 열면 켜져 있다. 켜진 ∨를 누르면 날짜 칸이 열린다. 원하는 동작은 금액 → 메모.
- 원인(추정): 소비 입력 시트는 열린 뒤 180ms 동안 `pointer-events:none`이다(시트를 연 손가락의 뒤늦은 클릭 차단). 두 번 탭은 이 사이에 금액 칸 포커스가 들어가고, 길게 누르기는 손을 뗄 때(대개 180ms 뒤) 들어간다. iPhone은 포커스 순간에 다음 칸이 있는지를 정하는데, 이때 시트가 터치 불가라 다음 칸이 없다고 본 것으로 보인다. 실기기 확인 전이라 확정이 아니다.
- 범위:
  - 소비 입력 시트: `pointer-events:none` 대신 처음 180ms 동안 시트 안의 `mousedown`·`click`을 캡처 단계에서 막는다(차단 목적은 같음).
  - 소비 입력·수정 시트: 날짜 칸 `tabIndex={-1}`. iPhone의 ∨·∧와 Tab 순차 이동에서 빠지고, 탭하면 그대로 열린다. 금액 칸 Tab → 메모는 기존 동작(`focusMemoOnTab`).
- 완료 기준: `npm run verify:isolated` 통과, 헤드리스 확인 통과, iPhone에서 두 번 탭·길게 누르기 모두 ∨가 켜지고 누르면 메모 칸으로 이동(사용자 QA).
- 검증:
  - `npm run verify:isolated` exit 0: lint, 도메인 57개, PWA 문법, build, 인증 설정, Origin 47개, route 25개.
  - 헤드리스 Edge(`qa/verify-keyboard-sheets.mjs`) 23/23: 두 번 탭 직후 시트 `pointer-events`가 `auto`이고 금액 칸 포커스, 180ms 안의 클릭은 무시됨, 두 시트 날짜 칸 `tabIndex=-1`, 마지막 카테고리에서 Tab → 메모, Task 33 키보드 위치 검사 유지, GET이 아닌 `/api` 요청 0건.
- 미실행: iPhone ∨ 버튼 상태·이동 확인(사용자 QA). 헤드리스는 iOS 키보드 보조 막대를 재현하지 못한다.
- 참고: 데스크톱 키보드로는 Tab으로 날짜 칸에 갈 수 없다(클릭으로는 가능). 모바일 우선 앱이라 수용.
- 배포(`c0b6861`, `bf8391e`): Quality CI success, Vercel Production success·SHA 일치, 운영 smoke 5개 통과.
- 1차 사용자 QA(iPhone Safari·PWA, 2026-10-30): 두 번 탭·길게 누르기 모두 ∨가 켜짐(1번 해결). 하지만 ∨를 눌러도 아무 칸으로도 이동하지 않음.

### Task 34 2차: ∨로 날짜 칸 건너뛰기 방식 변경 (2026-10-30)

- 원인(추정): 날짜 칸을 `tabIndex=-1`로 빼자 iPhone은 날짜 칸을 다음 칸으로 보고 ∨를 켰지만, 이동할 때는 순차 이동 대상이 아니라 포커스를 주지 못했다.
- 범위: `tabIndex=-1`을 되돌리고 `components/ui/use-date-field-skip.ts`(신규)를 두 시트 날짜 칸에 적용. 손가락으로 누르지 않았는데(1초 안에 `pointerdown` 없음) 날짜 칸에 포커스가 오면, 메모에서 왔으면 금액 칸으로, 그 밖에는 메모 칸으로 포커스 처리 안에서 바로 넘긴다. 날짜 칸을 직접 누르면 그대로 열린다.
- 검증:
  - `npm run verify:isolated` exit 0: lint, 도메인 57개, PWA 문법, build, 인증 설정, Origin 47개, route 25개.
  - 헤드리스 Edge(`qa/verify-keyboard-sheets.mjs`, 포커스 에뮬레이션 추가) 28/28: 두 시트 모두 금액 → (손가락 없이) 날짜 포커스 → 메모, 메모 → 날짜 포커스 → 금액, `pointerdown` 후 날짜 포커스는 날짜에 머묾, 날짜 칸 `tabIndex` 0, Task 33·34 1차 검사 유지, GET이 아닌 `/api` 요청 0건.
- 미실행: iPhone에서 ∨ → 메모 이동, ∧ → 금액 이동, 넘긴 칸에 바로 입력되는지(사용자 QA). iPhone이 날짜 선택기를 잠깐 띄웠다 닫는 깜빡임이 있을 수 있다.
- 2차 배포(`5d21bbd`, `a5df313`): Quality CI run `41050728191` success, Vercel Production success·SHA 일치, 운영 smoke 5개 통과.
- 2차 사용자 QA(iPhone Safari·PWA, 2026-10-30): 금액에서 ∨ → 메모 이동, 메모에 바로 입력, 메모에서 ∧ → 금액 이동 모두 정상. **Task 33·34 완료.**

### Task 35: npm audit 취약점 확인·조치 (2026-11-02)

- 범위: `npm audit`이 보고한 24개(high 1, moderate 23)의 원인 확인. 운영에 영향이 없는 범위에서 고칠 수 있는 것만 고친다. `package.json`은 바꾸지 않는다.
- 완료 기준: high 0건, `npm run verify:isolated` 통과, 남은 항목은 운영 영향 근거와 함께 기록.
- 원인(실제 취약점은 2개, 나머지 22개는 이 둘에 의존해서 함께 표시된 것):
  - zod `<4.6.6` (high, GHSA-mrhx-c7xc-m3w5, 큰 컬렉션 검증 시 메모리 고갈): eslint-plugin-react-hooks(개발 전용)만 사용. 앱 코드·운영 번들에는 없음.
  - minimatch `<11.0.1` (moderate, GHSA-g3hv-75wg-m249, 공격자가 glob 패턴을 정할 수 있을 때의 DoS): eslint 계열(개발 전용)과 exceljs → archiver/glob/readdir-glob/rimraf(운영). exceljs는 archiver의 `glob()`/`directory()`를 호출하지 않고, 앱이 사용자 입력을 glob 패턴으로 넘기는 곳도 없어 운영에서 공격 경로가 없음.
- 조치: `npm update zod` → lockfile에서 zod 4.4.3 → 4.6.7만 변경(기존 범위 `^3.25.0 || ^4.0.0` 안).
- 하지 않은 것과 이유:
  - `npm audit fix`: zod 외에 typescript-eslint 8.59 → 8.72 등 개발 도구와 운영 의존성 rimraf 2.7.1 → 2.2.8(2014년 버전으로 다운그레이드)까지 바꿔서 되돌림.
  - `npm audit fix --force`: exceljs 4.4.0 → 4.1.1 다운그레이드를 제안함. Excel 기능 회귀 위험이 더 큼.
  - minimatch를 `overrides`로 11로 올리기: glob 7·readdir-glob은 minimatch 3/5 API(기본 내보내기 함수)를 써서 11(이름 내보내기)로 바꾸면 깨짐.
- 남은 위험: minimatch moderate 23건(표시 기준)은 exceljs·eslint-config-next 상위 버전이 의존성을 바꿀 때까지 남는다.
- 검증: `npm run verify:isolated` exit 0(lint, 도메인, PWA 문법, build, 인증 설정, Origin, route 25개). 조치 후 `npm audit` high 0 / moderate 23, `npm audit --omit=dev` moderate 8(모두 minimatch 경유).
- 미실행: 커밋·push(승인 대기).

### Task 35 후속: 운영 audit 게이트 실패 해소 (2026-11-02)

- 배경: `87c0dc8` push 후 Quality CI(`41381597432`)가 `npm audit --omit=dev` 단계에서 실패. 운영 의존성 minimatch `<11.0.1`(GHSA-g3hv-75wg-m249, moderate)이 exceljs 경유로 걸림. 10-30 CI 통과 뒤 공개된 advisory.
- 정정: 위 Task 35의 "minimatch를 11로 올리면 glob 7·readdir-glob이 깨진다"는 판단은 검증 없이 쓴 추정이었다. 실제로는 깨지지 않았다(아래 검증).
- 조치: `package.json` `overrides`에 `"minimatch": "11.0.3"` 추가. lockfile의 minimatch 3.x·5.x·9.x·10.x가 모두 11.0.3으로 바뀜. 직접 의존성 변경 없음, exceljs 버전 유지.
- 검증:
  - `npm audit --omit=dev`: 0 vulnerabilities(이전 moderate 8). `npm audit`: 0 vulnerabilities.
  - `npm run verify:isolated` exit 0: lint, 도메인 57개(엑셀 쓰기·읽기·기간 내보내기 테스트 포함), PWA 문법, build, 인증 설정, Origin 47개, route 25개.
- 미실행: 운영 엑셀 가져오기·내보내기 실제 파일 확인(사용자 QA 대상이 아니라 로컬 테스트로 대체). 운영 배포 후 CI·Vercel·smoke 재확인은 push 후 진행.

### Task 36: 옛 VND 거래 수정 시 "VND 금액이 일치하지 않습니다" 오류 수정 (2026-11-02)

- 증상: 달력 탭에서 거래를 수정·저장하면 "KRW 금액과 환율로 계산한 VND 금액이 일치하지 않습니다. 예상 VND: 98007"로 거부됨.
- 원인: 2026-10-14 다중 통화 이전 VND 거래는 `input_to_krw`가 비어 있고 `amount_vnd`=입력값으로 저장됨. 수정 API는 `input_to_krw` 대신 `vnd_to_krw`를 넣고, 검사 함수가 VND 입력에도 "입력 → KRW(정수 반올림) → VND" 왕복값을 요구해 원래 VND와 어긋남. 앱 환산 함수로 1,500건 모의 시 1,400건 실패.
- 같은 뿌리의 정확성 문제: 10-14 이후 새 VND 입력은 `amount_vnd`가 KRW 왕복값으로 저장됨(예: 98,000 → 98,005).
- 범위: `lib/fx/transaction-amounts.ts`(VND 입력은 VND → KRW만 검사, `amount_vnd`는 입력값 또는 기존 왕복값 인정, 금액 계산 함수 추가), 새 입력·수정·오프라인 동기화에서 VND 입력의 `amount_vnd`=입력값, 도메인 테스트. 과거 거래는 재계산하지 않음(D-014).
- 완료 기준: 옛 VND 거래·10-14 이후 VND 거래·타 통화 거래 모두 검사 통과, 새 VND 입력은 `amount_vnd`=입력값, `npm run verify:isolated` 통과.
- 결과: `lib/fx/transaction-amounts.ts`에 `calculateTransactionAmounts` 추가(VND 입력은 `amount_vnd`=입력값, 그 외는 KRW 경유). 검사 함수는 VND 입력이면 KRW만 환산 검사하고 `amount_vnd`는 입력값 또는 10-14~11-02 왕복값을 인정. 새 입력(`use-spending-form.ts`)·수정 시트(`transaction-edit-sheet.tsx`)·오프라인 동기화(`offline-sync.ts`)가 같은 함수를 사용. 엑셀 가져오기도 같은 검사 함수를 쓰므로 옛 VND 행이 같은 이유로 거부되지 않음. 과거 거래 재계산·DB 변경 없음.
- 검증: `npm run verify:isolated` exit 0(lint, 도메인 58개 — 신규 "VND transactions keep the typed VND amount and old rows stay editable": 옛 거래·왕복값 거래 통과, 틀린 VND/KRW 거부, 환율 3종×500금액 전부 통과, USD·KRW 검사 유지 — PWA 문법, build, 인증 설정, Origin 47개, route 25개).
- 미실행: 운영 DB에서 영향받는 옛 VND 거래 건수 조회, 운영에서 실제 옛 거래 수정 확인(배포 후), 커밋·push(승인 대기).
- 배포(`9e3ad85`, `b14d78b`): Quality CI run `41394910717` success, Vercel Production success·SHA 일치(`b14d78b`), 운영 smoke 5개 통과.
- 사용자 운영 확인(2026-11-02): 3~10월 과거 거래 수정이 정상 반영됨. 처음에 "알림은 뜨지만 반영 안 됨"으로 보고됐으나 재확인 결과 정상이었다. 같은 날 헤드리스 재현(모의 `/api`, 10월 옛 VND 거래 메모·금액 수정 → 새로고침 후 유지)에서도 월에 따른 차이를 찾지 못했다.
- 위 확인으로 "운영에서 실제 옛 거래 수정 확인"은 완료. 영향받는 옛 VND 거래 건수 조회는 하지 않았다(수정이 정상이라 불필요).

### 운영 DB 백업 (2026-11-02)

- `node scripts/backup-supabase.mjs C:\Users\ryune\Rhojoonviet\Backups` → `20261102T060537.122Z`. transactions 1,255행, electric_meter_readings 87행, exchange_rate_logs 1,521행, app_settings 1행(10-30 백업 대비 거래 +34, 전기 +2, 환율 기록 +103).
- 월초 자동 백업(작업 스케줄러 등록)은 하지 않기로 사용자가 결정했다. 큰 작업 전·7일 경과 시 수동 백업한다.

### Task 37: `.gitattributes`로 줄바꿈 고정 (2026-11-02)

- 배경: 커밋 때 "LF will be replaced by CRLF" 경고가 났다. 원인은 Windows Git의 시스템 설정(`C:/Program Files/Git/etc/gitconfig`의 `core.autocrlf=true`)이다. WSL 저장소 설정은 `core.autocrlf=input`이고 저장소의 텍스트 파일 155개는 모두 LF다.
- 범위: 루트에 `.gitattributes` 추가. 텍스트는 LF로 고정(`* text=auto eol=lf`), 이미지·아이콘·폰트·엑셀은 binary. 기존 파일 내용은 바꾸지 않는다.
- 완료 기준: 추가 후 `git ls-files --eol`에서 모든 텍스트 파일이 `i/lf w/lf`, renormalize해도 바뀌는 파일 0개, `npm run verify:isolated` 통과.
- 검증: 텍스트 파일 155개 `i/lf w/lf attr/text=auto eol=lf`, `app/favicon.ico`는 binary. 임시 index에서 `git add --renormalize .` 후 HEAD 대비 바뀐 기존 파일 0개. Windows Git(`git.exe check-attr`)도 `eol: lf`로 인식. `npm run verify:isolated` exit 0(Task 38과 함께 실행).
- 미실행: 실제 커밋 때 경고가 사라지는지는 다음 커밋에서 확인한다(`git add --dry-run`은 두 경우 모두 경고를 내지 않아 비교가 안 됨).

### Task 38: 효과 없던 임시 키보드 입력칸(`keyboard-proxy`) 제거 (2026-11-02)

- 배경: Task 32 1차에서 넣은 `lib/client/keyboard-proxy.ts`는 두 번 탭 순간 보이지 않는 입력칸에 포커스를 줘 키보드를 먼저 띄우려 했다. iPhone 진단 기록에서 iOS가 7~35ms 만에 포커스를 해제했고 키보드도 뜨지 않았다. 지금 키보드는 4차 수정(`dblclick` 안에서 시트를 즉시 그리고 금액 칸 포커스)으로 뜬다. iOS는 `pointerup` 뒤 26~48ms에 `dblclick`을 보내고, 이때 `openQuickAdd`가 예약을 취소하며 임시 입력칸을 지운다.
- 범위: `lib/client/keyboard-proxy.ts`와 도메인 테스트 1개 삭제. `calendar-view.tsx`의 `primeKeyboardProxy`·`releaseKeyboardProxy` 호출, `use-modal-dialog-focus.ts`의 `isKeyboardProxy`·`releaseKeyboardProxy` 사용 제거. 두 번 탭 예비 타이머(250ms)·길게 누르기·`dblclick` 처리는 그대로 둔다.
- 완료 기준: `keyboard-proxy` 참조 0건, `npm run verify:isolated` 통과. iPhone 두 번 탭·길게 누르기 키보드 표시는 배포 후 사용자 확인이 필요하다.
- 결과: 파일 1개 삭제, `calendar-view.tsx`(호출 3곳 제거, 예비 타이머 설명 주석으로 교체), `use-modal-dialog-focus.ts`(이전 포커스 계산 단순화, 해제 호출 제거), 도메인 테스트 1개 삭제. 소스·스크립트의 `keyboard-proxy` 참조 0건(지난 TASKS 기록 제외).
- 검증: `npm run verify:isolated` exit 0: lint, 도메인 57개(58 → 57, 삭제한 테스트 1개), PWA 문법, build, 인증 설정, Origin 47개, route 25개.
- 미실행: 헤드리스 터치 재현(iOS 키보드 동작을 증명하지 못해 생략), iPhone Safari·PWA 두 번 탭·길게 누르기 키보드 표시(배포 후 사용자 확인), 커밋·push(승인 대기).
- 배포(`c3bd0a4` Task 37, `55b0ebd` Task 38, `1d4f1c0` docs): Quality CI run `41398258576` success, Vercel Production success·SHA 일치(`1d4f1c0`), 운영 smoke 5개 통과(`/login` 200, `/` 307, `/api/transactions` 401, `/manifest.webmanifest` 200, `/sw.js` 200).
- 배포 후 확인(2026-11-02):
  - Task 38: iPhone에서 두 번 탭·길게 누르기로 소비 입력 시트를 열 때 키보드가 정상으로 뜬다(사용자 확인).
  - Task 37: Windows Git 2.55.0(`core.autocrlf=true`)으로 저장소 bundle을 Windows 임시 폴더에 clone해 비교했다. `main`(`.gitattributes` 있음)은 체크아웃 파일 CR 0줄, LF 줄을 추가한 `README.md`를 `git add`해도 경고 없음. `c3bd0a4~1`(없음)은 `package.json` CR 41줄, 같은 `git add`에서 "LF will be replaced by CRLF" 경고가 났다. 임시 폴더는 지웠다.

### Task 39: 작업 환경을 WSL로 정리 (2026-11-02)

- 배경: 개발은 WSL `/home/ryunerho/projects/rhojoon`에서 하지만, Windows에 예전 작업 폴더 `C:\Users\ryune\Rhojoonviet\Source`(`a5df313`, 같은 Vercel 프로젝트에 연결, `.env.local` 있음)와 백업 폴더가 남아 있었다. Vercel CLI도 Windows 설치본(58.9.1)을 쓰고 있었고, 문서에는 Windows 경로가 현재 작업 위치로 적혀 있었다.
- 범위: (1) 현재 프로젝트 검증 뒤 예전 `Source` 삭제 (2) WSL에 Vercel CLI 설치 (3) 문서를 현재 방식으로 갱신 (4) 백업 폴더를 WSL `../Backups`로 이동. 앱 코드·의존성·운영 설정은 바꾸지 않는다.
- 완료 기준: WSL에서 `verify:isolated` 통과, 운영 DB 읽기·Vercel CLI 로그인 확인, 백업 sha256 전부 일치, 예전 폴더에만 있는 내용 0건 확인 후 삭제, 문서의 "현재 작업 위치"가 WSL 경로.
- 결과:
  - 검증: `npm run verify:isolated` exit 0(lint, 도메인 57개, 인증 설정, Origin 47개, route 25개). `.env.local` service role로 읽기 전용 행 수 조회 정상(거래 1,255·전기 87·환율 기록 1,524·설정 1). 운영 smoke 5개는 `3c2713c` 배포 때 통과.
  - 예전 `Source`: 미푸시 커밋·stash 0건, 줄바꿈 차이를 빼면 바뀐 파일은 `docs/TASKS.md` 1개(그 2줄은 이미 WSL 저장소에 커밋됨). `.env.local` sha256 같음, `artifacts/`·`.vercel/`·`supabase/.temp/` 내용 같음. 확인 뒤 삭제(1.3GB).
  - Vercel CLI 65.9.0을 WSL 전역(`~/.local/node/bin/vercel`)에 설치. `PATH`에서 Windows 설치본보다 앞선다. `vercel whoami`·`vercel ls --prod` 정상. 설치 때 `esbuild`·`koffi` install script는 npm 기본 정책으로 실행되지 않았다(조회·배포 확인 명령에는 영향 없음).
  - 백업: `C:\Users\ryune\Rhojoonviet\Backups` → `/home/ryunerho/projects/Backups`(권한 700). 파일 3,223개·폴더 442개, sha256 전부 일치 확인 후 Windows 쪽 삭제. 새 경로로 백업 1회 실행(`20261102T063114.234Z`, 거래 1,255·전기 87·환율 기록 1,524·설정 1행).
  - 문서: `CLAUDE.md`(작업 위치·백업 경로·Supabase CLI 로그인), `README.md`·`AGENTS.md`·`docs/OPERATIONS.md`에 현재 환경 절 추가, 예전 "현재" 절은 날짜 기록으로 표시. `docs/HANDOFF*.md`와 지난 TASKS 기록은 당시 기록이라 그대로 둔다.
  - Supabase CLI: WSL에 로그인이 없어(예전 로그인은 Windows 쪽에 있었던 것으로 보임) 사용자가 별도 WSL 터미널에서 `login` 실행(`!` 실행은 TTY가 없어 실패). 이후 `migration list` 로컬 10개·운영 10개 모두 일치(마지막 `20261030000000`), `db advisors --linked` 0건.
- 미실행·남은 것: OneDrive 원본(`C:\Users\ryune\OneDrive\문서\ChatGPT\rhojoonviet`)은 건드리지 않았다. 백업이 WSL 디스크 한 곳에만 있으나 클라우드 복사는 하지 않기로 결정(2026-11-02, 사용자 결정). 커밋·push 승인 대기.
- 배포(`60fef90`): Quality CI run `41401276673` success, Vercel Production success·SHA 일치, 운영 smoke 5개 통과.
- 후속(사용자 결정 "전부 삭제"): Windows `C:\Users\ryune\Rhojoonviet`에 남은 `qa/`(헤드리스 Edge QA 스크립트·스크린샷), `Analysis/`(아키텍처 가이드 PDF), `HANDOFF-CLAUDE-CODE.md`, `RESUME.md`, `CLEANUP.md`, `.workbuddy-ai/`를 지우고 폴더도 삭제했다. 지우기 전 저장소 코드·스크립트·CI·설정·`.env.local`에서 참조 0건 확인. `CLAUDE.md`의 `HANDOFF-CLAUDE-CODE.md` 경로 언급을 뺐다. 저장소 밖 QA 도구는 이제 없으므로, 화면 확인이 필요하면 저장소 안에 자동 테스트를 새로 만든다.

### Task 40: 전기 기록 수정 때 일자도 바꾸기 (2026-11-02)

- 배경: 지금 전기 기록 수정은 계량기 수치만 바꿀 수 있다. 날짜를 잘못 넣으면 삭제 후 다시 입력해야 한다.
- 범위: 같은 달 안에서만 일자 변경을 허용한다. 다른 달로 옮기는 것은 제외한다. 두 달의 월 첫 입력값(기준값)이 함께 바뀌고 기록이 현재 화면 목록에서 사라지기 때문이다.
  - `supabase/migrations/20261102000000_update_electric_reading_date.sql`: `update_electric_reading(uuid, numeric, date)` 추가. 같은 달 확인, 같은 날짜 기록 중복 거부, 이전·이후 기록 비교 시 자기 자신 제외. 기존 2인자 함수는 배포 순서 때문에 남긴다(정리는 나중에).
  - `app/api/electric-readings/[id]/route.ts` PATCH: `readingDate`를 선택 입력으로 받는다. 없으면 기존 날짜를 쓴다.
  - `components/electric/electric-view.tsx`: 수정 폼에 일자 입력(같은 달 min·max)을 추가한다.
- 완료 기준: `npm run verify:isolated` 통과. 같은 달 밖 날짜와 중복 날짜가 400/409로 거부된다. 수정 DB 적용·운영 확인·커밋·push는 사용자 승인 후에만 한다.
- 결과:
  - migration `20261102000000_update_electric_reading_date.sql`: 3인자 함수 추가, 같은 달 아니면 `same month` 오류, 같은 날짜 기록 있으면 `already exists` 오류, 이전·이후 비교에서 자기 자신(`id <> p_id`) 제외, 권한은 service_role만.
  - PATCH `/api/electric-readings/:id`: `readingDate` 선택 입력(생략하면 기존 날짜). 형식 오류 400, 다른 달 400, 같은 날짜 중복 409. 기존 2인자 함수는 그대로 둔다.
  - 수정 폼: 일자 입력 추가(해당 달의 1일~말일만 선택되도록 min·max). 일자 비어 있으면 저장 불가.
- 검증: `npm run verify:isolated` exit 0(lint, 도메인 57개, 인증 설정, Origin 47개, route 25개).
- 운영 DB 적용(사용자 승인 후, 2026-11-02): `npx --yes supabase@2.113.0 db push --linked`로 `20261102000000` 적용. dry-run은 대기 migration 1개만 표시. `migration list` 로컬·운영 11개 일치. `db query`로 확인: 3인자 함수 존재, service_role 실행 가능, authenticated 실행 불가.
- 권한 점검: `node scripts/supabase-access-smoke-test.mjs` 통과(익명 거부, service_role 검증 경로 도달). 이 스크립트는 기존 RPC 검증 경로만 본다. 새 3인자 함수의 실제 날짜 변경 경로는 확인하지 않았다.
- 미실행: 로컬 DB가 없어 migration SQL은 실행하지 못했다(문법 검토만). 운영에서 실제 날짜 변경·중복 거부 확인, iPhone 실기기 확인. 앱 배포(push)는 별도 승인 대기. 다른 달로 옮기기는 하지 않는다(범위 밖).
- 배포 순서: migration은 이미 운영에 적용됐다. 옛 코드도 2인자 함수를 쓰므로 적용만으로 현재 운영이 깨지지 않는다.
- 배포(`cf467cf` 앱, `7f5f67c` docs): Quality CI run `41419561472` success, Vercel production `dpl_8NmG4PS1wqt1xuzeGbtHyckfSnS6` Ready(생성 시각이 CI 실행 시각과 같음, CLI로 SHA 필드는 직접 확인하지 못함), 운영 smoke 5개 통과(`/login` 200, `/` 307, `/api/transactions` 401, `/manifest.webmanifest` 200, `/sw.js` 200).
- 운영 확인(2026-11-02, 사용자): 같은 달 안에서 일자 변경 성공, 이미 기록이 있는 날짜로 바꾸면 거부됨. 다만 거부될 때 경고가 화면에 보이지 않았다(오류 문구가 페이지 위쪽에만 표시되고 수정 폼은 목록 아래쪽에 있음) → Task 41. iPhone 실기기의 날짜 입력은 확인하지 않았다.

### Task 41: 전기 기록 일자 중복 시 경고 팝업 (2026-11-02)

- 배경: Task 40 운영 확인에서, 이미 기록이 있는 날짜로 수정하면 저장은 거부되지만 경고가 보이지 않았다. 오류 문구가 페이지 위쪽 입력 폼 아래에만 표시되기 때문이다.
- 범위: 수정 저장이 날짜 중복(409)으로 거부되면 "이미 기록이 존재합니다" 팝업을 띄운다. 수정 폼은 그대로 두어 날짜를 다시 고를 수 있게 한다. 다른 수정 오류의 표시 방식은 바꾸지 않는다.
  - PATCH `/api/electric-readings/:id`: 날짜 중복 409 응답에 `code: "ELECTRIC_READING_DATE_EXISTS"`를 붙이고 문구를 "이미 해당 날짜에 기록이 존재합니다. 확인해 주세요."로 바꾼다.
  - `components/ui/notice-dialog.tsx`: 확인 버튼 하나인 경고 팝업(`alertdialog`, Esc로 닫힘, 포커스 가둠).
  - `components/electric/electric-view.tsx`: 위 코드를 받으면 팝업을 띄운다.
- 완료 기준: `npm run verify:isolated` 통과, 날짜 중복 응답 코드와 팝업 연결을 확인하는 도메인 테스트 추가.
- 결과: 위 범위대로 수정. 팝업은 "이미 기록이 존재합니다 / 선택한 날짜에 이미 계량기 기록이 있습니다. 날짜를 확인해 주세요." 확인 버튼을 누르면 닫히고 수정 폼은 그대로 남는다.
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 58개(57 → 58, 새 테스트: PATCH 날짜 중복이 409와 코드를 돌려주는지, 다른 달 날짜는 400이고 RPC를 부르지 않는지, 수정 폼이 이 코드에서 팝업을 띄우도록 연결됐는지), PWA 문법, build, 인증 설정, Origin 47개, route 25개.
- 미실행: 실제 브라우저에서 팝업을 렌더링하는 테스트(저장소에 브라우저 테스트 도구가 없다), iPhone 실기기 확인. 다른 수정 오류(이전 값보다 작음 등)도 같은 이유로 화면에 보이지 않을 수 있지만 이번 범위에서는 제외했다.
- 배포(`61c6c75` 앱, `c95665b` docs): Quality CI run `41465251880` success, Vercel production Ready, 운영 smoke 5개 통과.
- 운영 확인(2026-11-03, 사용자): 일자 중복 수정 시 팝업 표시, 확인 후 수정 폼 유지, 정상 날짜 수정 성공. 다른 수정 오류도 팝업으로 → Task 43.

### Task 42: 옛 2인자 `update_electric_reading` 함수 삭제 (2026-11-02)

- 배경: Task 40에서 3인자 함수 `(uuid, numeric, date)`를 추가하면서 배포 순서 때문에 2인자 함수 `(uuid, numeric)`를 남겼다. 운영 앱이 3인자 함수로 일자를 바꾸는 것을 사용자가 확인했으므로(Task 40 운영 확인), 2인자 함수는 더 이상 쓰이지 않는다.
- 범위: `supabase/migrations/20261102010000_drop_legacy_update_electric_reading.sql`(`drop function if exists public.update_electric_reading(uuid, numeric)`). `scripts/supabase-access-smoke-test.mjs`의 확인 대상을 3인자 함수로 바꾼다.
- 완료 기준: 저장소 코드에서 2인자 호출 0건, 운영 적용 후 `migration list` 로컬·운영 일치, 3인자 함수만 남고 service_role만 실행 가능, `supabase-access-smoke-test.mjs` 통과.
- 결과: 앱 코드의 RPC 호출은 3인자 1곳뿐(`app/api/electric-readings/[id]/route.ts`). `npm run verify:isolated` exit 0(Task 41과 함께 실행). 운영 dry-run: 대기 migration은 이 파일 1개.
- 미실행: 운영 DB 적용(`db push`)이 Claude Code 자동 권한 검사에서 막혀 실행하지 못했다. 사용자 확인 후 적용한다. 적용 전까지 이 migration 파일은 커밋하지 않는다.
- 운영 DB 적용(사용자 승인 후, 2026-11-03): dry-run 대기 migration 1개 확인 뒤 `npx --yes supabase@2.113.0 db push --linked`로 `20261102010000` 적용. `migration list` 로컬·운영 12개 일치. `pg_proc` 조회: `update_electric_reading(uuid,numeric,date)` 1개만 남음, service_role 실행 가능, authenticated·anon 실행 불가. `node scripts/supabase-access-smoke-test.mjs` 통과(`update_electric_reading` 익명 거부, service_role 검증 경로 도달).
- 미실행: 적용 후 운영 화면에서 수정 저장 재확인(앱은 Task 40부터 3인자 함수만 호출하므로 영향 없음으로 판단).

### Task 43: 전기 기록 수정 오류를 모두 팝업으로 (2026-11-03)

- 배경: Task 41은 일자 중복만 팝업으로 띄웠다. "이전 값보다 작음" 같은 다른 수정 오류는 페이지 위쪽에만 표시돼, 목록 아래에 있는 수정 폼에서는 보이지 않는다.
- 범위: `components/electric/electric-view.tsx`의 `handleUpdateReading`에서 생기는 모든 오류(입력 누락, 서버 400/404/409/500, 네트워크 오류)를 같은 `NoticeDialog`로 띄운다. 일자 중복은 기존 제목·문구를 그대로 쓰고, 나머지는 제목 "수정할 수 없습니다"에 서버 문구를 보여 준다. 새 입력·삭제 오류 표시는 바꾸지 않는다.
- 완료 기준: `npm run verify:isolated` 통과, 수정 오류가 위쪽 상태 문구로만 가지 않는지 확인하는 도메인 테스트 추가.
- 결과: `duplicateDateNotice`(참/거짓)를 `editNotice`(제목·설명)로 바꿨다. 입력 누락·서버 오류·네트워크 오류 모두 팝업으로 뜨고, 확인을 누르면 수정 폼이 그대로 남는다.
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 60개(58 → 60, Task 43·44 각 1개), PWA 문법, build, 인증 설정, Origin 47개, route 25개. Task 41 테스트는 새 구조에 맞게 고쳤다.
- 미실행: 실제 브라우저 렌더링 테스트(저장소에 도구 없음), iPhone 실기기 확인.

### Task 44: 카테고리를 눌러도 iPhone 키보드 유지 (2026-11-03)

- 배경: iPhone에서 소비 입력·수정 시트의 카테고리 칩을 누르면 금액 칸의 포커스가 빠지면서 키보드가 닫힌다.
- 범위: 공용 `components/ui/category-chips.tsx`의 칩 버튼에서 `mousedown` 기본 동작(포커스 이동)을 막는다. 선택은 지금처럼 `onClick`에서 한다. 이 컴포넌트를 소비 입력 시트(`calendar-quick-add-sheet.tsx`)와 수정 시트(`transaction-edit-sheet.tsx`)가 함께 쓰므로 두 곳에 같이 적용된다.
- 완료 기준: `npm run verify:isolated` 통과, 칩의 `mousedown`이 기본 동작을 막는지와 클릭하면 선택되는지 확인하는 도메인 테스트 추가. iPhone 실기기 키보드 유지는 배포 후 사용자가 확인한다.
- 결과: 칩 버튼에 `onMouseDown={(event) => event.preventDefault()}` 추가. Tab 키로 칩에 이동해 Enter·Space로 고르는 동작은 그대로다.
- 검증: `npm run verify:isolated` exit 0(Task 43과 함께 실행). 새 테스트는 칩 컴포넌트를 직접 실행해 모든 칩의 `mousedown`이 기본 동작을 막는지, 클릭하면 해당 카테고리가 선택되는지, 두 시트가 공용 칩을 쓰는지 확인한다.
- 미실행: iPhone Safari·PWA에서 키보드가 실제로 열린 채 남는지(헤드리스로 iOS 키보드를 재현할 수 없음, 배포 후 사용자 확인).

### Task 45: 인수인계서를 `/handover` 스킬 기준 `HANDOVER.md`로 전환 (2026-11-03)

- 배경: 사용자가 `/handover` 스킬을 만들어 인수인계서를 프로젝트 루트 `HANDOVER.md`로 작성하기로 했다. 기존 `docs/NEXT_STEPS.md`는 대체된다.
- 범위: `CLAUDE.md` 0·0-1항, `AGENTS.md` 인수인계서 항목을 `HANDOVER.md` 기준으로 고친다. `.gitignore`에 `/HANDOVER.md`를 추가한다. 로컬 전용 `docs/NEXT_STEPS.md`는 삭제한다(git 추적 대상 아님). 앱 코드·의존성·DB는 건드리지 않는다.
- 완료 기준: 규칙 문서 세 곳이 같은 파일명을 가리키고, `HANDOVER.md`가 커밋되지 않도록 ignore에 들어간다.
- 결과: 위 문서·설정 변경 완료. `docs/NEXT_STEPS.md` 삭제 완료.
- 검증: 문서·설정 변경만 있어 `npm run verify:isolated`는 실행하지 않았다. `git check-ignore`로 `HANDOVER.md`가 무시됨을 확인했다.
- 미실행: 없음. `/handover` 스킬의 실제 실행은 사용자가 필요할 때 직접 한다.

### Task 46: 은행(SOL VN) 결제 알림 해석 함수 (2026-11-03)

- 배경: iOS 27 단축어가 SOL VN 알림 본문을 받아 서버로 보내면, 앱이 금액·소비일자·메모를 자동으로 채우고 사용자는 카테고리만 고르는 흐름을 만든다(Task 47~50 예정). 이번 task는 그 첫 단계로 알림 문장을 해석하는 순수 함수만 만든다. 2026-11-03 사용자 iPhone 시험에서 단축어가 확인 없이·잠금 상태에서도 실행되고 본문 원문을 그대로 받는 것을 확인했다. Zalo는 쓰지 않는다.
- 범위: `lib/bank-notification/parse.ts`의 `parseBankNotification(text, receivedAt)`. 서버 API·DB·화면은 바꾸지 않는다.
  - `Debit정상승인 …` (카드 결제): 등록 대상. 금액(VND 정수 문자열), 메모 = 가맹점 이름(예: `SAMPLE FOOD MARKET`).
  - `계좌번호 … 출금- VND …` (출금·이체): 등록 대상. 금액만 채우고 메모는 빈 값(끝의 참조코드는 버린다).
  - 소비일자: 두 종류 모두 **알림 수신 시각을 `Asia/Ho_Chi_Minh` 날짜로 바꾼 값**(사용자 지정). 카드 본문의 날짜는 쓰지 않는다. 카드 끝자리는 확인하지 않는다.
  - `Debit승인취소`, `계좌번호 … 입금 +`: 제외.
  - 그 밖의 문장, 금액이 0이거나 형식이 다른 경우: 해석 불가(금액을 추측하지 않는다).
  - 빈 본문, 시간대 없는 수신 시각, 없는 날짜: 입력 오류(이후 API에서 400).
- 완료 기준: `npm run verify:isolated` 통과. 실제 알림 샘플 9개(등록 7, 제외 2)와 경계 경우(공백·줄바꿈, 금액 0, 쉼표 형식 오류, 알 수 없는 문구, 빈 본문, 잘못된 수신 시각, 베트남 날짜 넘어감)를 도메인 테스트로 고정.
- 결과: `parseBankNotification(text, receivedAt)`가 `accepted`(종류·`amountVnd`·`spentOn`·`memo`) / `ignored`(승인취소·입금) / `unparsed` / `invalid`(`text`·`received_at`) 중 하나를 돌려준다. 수신 시각은 시간대(`Z` 또는 `±hh:mm`)가 붙은 ISO 8601만 받는다. 금액은 쉼표 자리가 맞는 정수만 받고(`15,48,00`·소수·0은 해석 불가), 메모는 가맹점 이름(공백 정리, 최대 200자). 가맹점 이름에 쉼표·슬래시가 있어도 `,출금가능금액` 앞까지를 메모로 쓴다.
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 63개(60 → 63, 새 테스트 3개: 실제 샘플 9개와 공백·줄바꿈·참조코드 유무, 제외·해석 불가 11개, 베트남 날짜 경계(UTC 16:59:59 / 17:00, +09:00)와 잘못된 수신 시각·본문), PWA 문법, build, 인증 설정, Origin 47개, route 25개.
- 미실행: 이 함수는 아직 어디에서도 호출되지 않는다(API·DB·화면은 Task 47~49). 단축어가 실제로 보내는 수신 시각 형식은 확인하지 않았다(Task 50에서 ISO 8601로 지정). 카드 끝자리 60의 승인 알림은 과거 샘플 1건으로만 확인했다.

### Task 47: 은행 알림 "분류 대기" 테이블 migration (2026-11-03)

- 배경: Task 46의 해석 결과를 단축어 접수 API(Task 48)가 저장하고, 달력 탭(Task 49)에서 카테고리를 골라 거래로 등록한다. 그 저장소와 "거래 저장 = 등록 처리"를 한 번에 묶는 장치가 필요하다.
- 범위: `supabase/migrations/20261103000000_bank_notifications.sql`. `scripts/supabase-access-smoke-test.mjs` 확인 대상에 `bank_notifications` 추가. 앱 코드는 바꾸지 않는다.
  - `bank_notifications`: 공백 정리한 원문(고유값으로 중복 접수 차단), 종류(`card_approval`/`account_withdrawal`/`unparsed`), 금액(VND 정수, 해석 불가면 비움), 소비일자(수신 시각의 베트남 날짜), 메모(가맹점 또는 빈 값), 수신 시각, 상태(`pending`/`registered`/`dismissed`). RLS 켜고 service_role만 접근.
  - `transactions.bank_notification_id`(선택, 알림 하나당 거래 하나, 알림 삭제 시 연결만 끊음).
  - 거래 insert 트리거: 연결된 알림이 `pending`이면 `registered`로 바꾸고, 아니면 예외로 거래 저장까지 되돌린다. 거래를 나중에 지워도 알림은 다시 대기로 돌아오지 않는다.
  - 카드 끝자리·참조코드는 저장하지 않는다(사용자 지정).
- 완료 기준: 운영 적용(승인 후) 뒤 `migration list` 로컬·운영 일치, 익명 접근 거부, `supabase-access-smoke-test.mjs` 통과, 기존 거래 저장·Excel 교체 함수가 그대로 동작(새 열은 선택 입력).
- 운영 DB 적용(사용자 승인 후, 2026-11-03): dry-run 대기 migration 1개(`20261103000000`) 확인. Claude Code의 `db push`는 자동 권한 검사에서 막혀, 사용자가 `npx --yes supabase@2.113.0 db push --linked --yes`로 직접 적용했다. `migration list` 로컬·운영 13개 일치.
- 검증: `db query`로 `bank_notifications` RLS 켜짐, anon·authenticated 조회 불가, service_role 쓰기 가능, `transactions.bank_notification_id` 열 존재, 트리거 2개(`set_bank_notifications_updated_at`, `mark_bank_notification_registered`) 존재, 트리거 함수는 service_role만 실행 가능. `node scripts/supabase-access-smoke-test.mjs` 통과(`bank_notifications` 익명 거부 42501, 0행). `db advisors` 문제 없음.
- 미실행: 트리거의 실제 동작(대기 알림 연결 거래 저장 → 등록, 등록·무시된 알림 연결 시 거래 저장 거부)은 운영에 테스트 데이터를 넣어야 해서 확인하지 않았다. Task 49 route 테스트와 운영 첫 사용 때 확인한다. 앱 코드 변경이 없어 `verify:isolated`는 Task 48과 함께 실행한다.

### Task 48: 단축어 알림 접수 API (2026-11-03)

- 배경: iOS 단축어가 SOL VN 알림 본문을 서버로 보낼 경로가 필요하다. 단축어는 앱 로그인 쿠키가 없으므로 전용 토큰으로 인증한다. 사용자가 경로 작성과 `BANK_NOTIFICATION_TOKEN` 추가를 승인했다(2026-11-03).
- 범위:
  - `app/api/bank-notifications/intake/route.ts`(POST). 요청: `Authorization: Bearer <토큰>`, JSON `{ text, receivedAt }`(`receivedAt`은 시간대가 붙은 ISO 8601).
  - 응답: 토큰 환경변수 없음·32자 미만 503(fail-closed), 토큰 없음·불일치 401, 잘못된 JSON·본문·수신 시각·1000자 초과 400, 승인취소·입금 200 `ignored`(저장 안 함), 등록 대상·해석 불가 201 `pending`(`bank_notifications`에 저장), 같은 원문 재접수 200 `duplicate`. 거래는 만들지 않는다.
  - `proxy.ts`: `/api/bank-notifications/intake`의 POST만 세션 검사를 건너뛴다. 외부 Origin 차단은 그대로 적용된다. 다른 메서드·다른 경로는 기존처럼 세션이 필요하다.
  - 토큰 비교는 기존 `passwordsMatch`(SHA-256 후 timingSafeEqual).
  - `.env.example`에 `BANK_NOTIFICATION_TOKEN` 추가(값은 비움).
- 완료 기준: `npm run verify:isolated` 통과. route 테스트로 토큰 경계(없음·불일치·Bearer 아님·세션 쿠키만 있음 401), 입력 검증 400, 제외 200, 등록 대상이 세션 없이 저장 단계까지 도달, 외부 Origin 403, 예외가 intake POST에만 적용됨을 확인. 토큰 미설정 시 503을 auth-config 테스트로 확인.
- 결과: 위 범위대로 작성. 저장 행은 Task 46 해석 결과를 그대로 쓰고, 해석 불가는 금액 없이 수신 날짜·원문만 저장한다.
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 63개, PWA 문법, build, 인증 설정(토큰 미설정 시 intake 503 추가), Origin 47개, intake 15개(새로 추가), route 25개.
- 미실행: 실제 DB 저장·중복 접수(`23505` → `duplicate`)는 테스트 서버에 DB가 없어 확인하지 못했다(배포 후 운영 접수로 확인). Vercel·`.env.local`에 토큰 값 설정, 커밋·배포는 별도 확인 후 진행한다.
- 토큰 설정(사용자 승인 후, 2026-11-03): 48자 무작위 토큰을 만들어 Vercel production `BANK_NOTIFICATION_TOKEN`(Sensitive)과 로컬 `.env.local`에 넣었다. 값은 출력하지 않았다.
- 배포(`e39fccd` 앱, `8493233` docs): Quality CI run `41599492840` success, Vercel production `dpl_DtvHvixJH11JnBs8r7S1RNHmK3qu` Ready(GitHub 배포 상태로 SHA `8493233` 일치 확인), 운영 smoke 5개 통과(`/login` 200, `/` 307, `/api/transactions` 401, `/manifest.webmanifest` 200, `/sw.js` 200). 추가: 토큰 없이 intake POST 401(503이 아니므로 운영에 토큰이 설정됨), intake GET 401(로그인 필요).
- 미실행: 토큰을 넣은 운영 접수(실제 DB 저장·중복 처리)는 운영 데이터를 쓰므로 하지 않았다. Task 50 단축어 설정 후 첫 실제 알림으로 확인한다.

### Task 50: iOS 단축어 → 알림 접수 API 연결 안내 (2026-11-03)

- 배경: Task 48 접수 API가 운영에 배포됐다. 기존 단축어 `rhojoon sol`은 SOL VN 알림 본문을 "알림 보기"로 띄우기만 한다. 실제 알림을 먼저 쌓아 운영 저장·중복 차단·해석을 실데이터로 확인하려고 Task 49(화면)보다 먼저 한다(사용자 결정).
- 범위: 코드·DB·환경변수 변경 없음. 단축어 설정 안내만 한다.
  - 필터: 본문에 `Debit` 또는 `계좌번호`가 있을 때만 전송한다(OTP·광고 등 다른 SOL VN 알림이 원문 그대로 DB에 저장되지 않게). 승인취소·입금은 서버가 `ignored`로 버린다.
  - "URL의 콘텐츠 가져오기": POST `https://rhojoonviet.vercel.app/api/bank-notifications/intake`, 헤더 `Authorization: Bearer <토큰>`, JSON 본문 `text`(알림 본문), `receivedAt`(현재 날짜, ISO 8601·시간 포함).
  - 토큰은 채팅·로그에 출력하지 않는다. 사용자가 `.env.local`에서 직접 옮긴다.
  - 처음 며칠은 응답을 "알림 보기"로 띄워 결과(`pending`/`ignored`/`duplicate`/오류)를 확인한다.
- 완료 기준: 첫 실제 결제 알림 후 `bank_notifications`를 읽기 전용으로 조회해 kind·amount_vnd·spent_date·memo가 알림과 맞는지 확인한다.
- 결과(2026-11-03): 사용자가 `rhojoon sol` 자동화를 위 구성으로 바꿨다(트리거 SOL VN → If Any: Body contains `Debit`/`계좌번호` → Format Current Date(ISO 8601, 시간 포함) → Get Contents of URL(POST, Authorization 헤더, JSON `text`=Body, `receivedAt`=Formatted Date) → Show Notification(Contents of URL)). 처음에 Date Format이 Short로 되어 있어 ISO 8601로 고쳤다.
- 검증: 실제 카드 결제(끝자리 60) 1건 후 운영 `bank_notifications`를 읽기 전용으로 조회. 1행 저장: kind `card_approval`, status `pending`, amount_vnd `22000`, spent_date `2026-11-03`, memo `Shopee`, received_at `2026-11-03 08:55:27+00`(베트남 15:55:27, 본문 시각 15:55와 일치). 단축어가 자동 실행되어 POST까지 보내는 것을 확인했다(이때 잠금 상태였는지는 기록하지 않았다).
- 미실행: 계좌 출금 알림, 중복 접수(`duplicate`), 잠금 상태에서의 POST 전송, 승인취소·입금 `ignored`는 아직 실제 알림이 없어 확인하지 못했다. 트리거(거래 저장 → registered)는 Task 49에서 확인한다.
- 추가 검증(2026-11-03): 같은 가맹점·같은 금액으로 다른 카드(끝자리 04) 결제 1건. 별도 행으로 저장됨(card_approval, pending, 22000, 2026-11-03, `Shopee`, received_at 09:00:01+00). 두 알림은 본문의 시각·출금가능금액이 달라 원문이 다르므로 중복으로 잘못 걸러지지 않았다. 같은 알림 재접수(`duplicate`)는 여전히 미확인.
- 추가 확인(사용자, 2026-11-04): 실제 계좌 출금 알림이 정상 접수되는 것을 사용자가 확인했다(DB 행 값은 이 기록에 남기지 않았다). 중복 접수(`duplicate`), 잠금 상태 전송, 승인취소·입금 `ignored`는 여전히 미확인.
- 추가 확인(사용자, 2026-11-04): 휴대폰이 잠긴 상태에서도 단축어가 알림을 보내 접수되는 것을 사용자가 확인했다. 남은 미확인: 중복 접수(`duplicate`), 승인취소·입금 `ignored`.
- 읽기 전용 조회(사용자 실행, 2026-11-04, 최근 10행 → 4행): `account_withdrawal` registered 84000 2026-11-04 memo `""` received_at 01:38:44+00 / `card_approval` registered 36667 2026-11-03 `Google One` 14:07:02+00 / 기존 Shopee 2건(registered·dismissed). 출금 알림의 금액·날짜 저장, 저장 후 registered 전환을 행 값으로 확인했다. `ignored`·`duplicate`는 접수 API가 행을 만들지 않고 응답만 보내므로 이 조회로는 확인할 수 없다. 해당 알림이 오면 단축어의 "알림 보기" 응답(`{"status":"ignored",...}`·`{"status":"duplicate"}`)으로 확인한다.

### Task 49: 달력 탭 "분류 대기" 화면 (2026-11-03)

- 배경: Task 50으로 실제 SOL VN 알림이 `bank_notifications`(pending)에 쌓이기 시작했다(2026-11-03 2건). 사용자가 카테고리만 골라 거래로 등록하거나 무시할 화면이 필요하다. 기존 UI/UX와 맞춘다(사용자 요청).
- 범위:
  - `GET /api/bank-notifications`(세션 필요): 대기 알림 목록(수신 순).
  - `PATCH /api/bank-notifications/[id]`(세션 필요): `{ status: "dismissed" }`만 받는다. 대기 상태일 때만 바꾸고, 아니면 409.
  - `POST /api/transactions`: 선택 입력 `bankNotificationId`(UUID)를 `bank_notification_id`에 넣는다. DB 트리거 예외(`Bank notification is not pending`)·연결 중복·없는 알림은 409 `BANK_NOTIFICATION_NOT_PENDING`으로 바꾼다.
  - 달력 탭: 대기 알림이 있을 때만 월 헤더 아래에 "분류 대기 N건" 카드(선택 날짜 내역 목록과 같은 모양의 행). 행을 누르면 기존 소비 입력 시트가 금액(VND)·소비일자·메모가 채워진 채 열리고, 알림 원문을 함께 보여준다. 저장 / 알림 무시(확인 대화상자). 앱으로 돌아오면(화면 다시 보임) 목록을 다시 읽는다.
  - 알림 등록은 온라인에서만 한다(오프라인 보관함에 넣지 않는다). 입력 통화는 설정 통화와 관계없이 VND로 고정한다.
  - localStorage 캐시는 늘리지 않는다.
- 완료 기준: `npm run verify:isolated` 통과. 도메인 테스트로 거래 저장의 409 변환·`bank_notification_id` 저장, 무시 PATCH의 대기 상태 조건·409, 목록 응답 변환을 확인. route 테스트로 새 경로의 세션 필요(401)·입력 검증(400)을 확인.
- 결과:
  - 새 파일: `lib/bank-notification/pending.ts`(목록 형태·변환, 오류 코드, 알림 연결 DB 오류 판별), `app/api/bank-notifications/route.ts`(GET), `app/api/bank-notifications/[id]/route.ts`(PATCH 무시), `components/calendar/use-bank-notifications.ts`(목록 조회·무시, 화면 다시 보일 때 재조회, 캐시 없음).
  - `POST /api/transactions`: `bankNotificationId` 검증(UUID)·저장. 트리거 예외(P0001)·없는 알림(23503)·다른 거래가 이미 연결(23505이면서 같은 ID 거래 없음)은 409 `BANK_NOTIFICATION_NOT_PENDING`. 같은 요청 재전송은 기존처럼 저장된 거래를 돌려준다. 일반 저장은 `bank_notification_id`를 건드리지 않는다.
  - `use-spending-form.ts`: 선택 옵션(초기 금액·메모, 고정 입력 통화, 알림 ID, 409 콜백). 알림 모드는 VND 고정, 오프라인이면 저장하지 않고 안내, 오프라인 보관함으로 넘기지 않는다. 일반 입력 동작은 그대로다.
  - `calendar-quick-add-sheet.tsx`: 알림 모드에서 머리글 "알림 등록", 알림 종류·원문 표시, 하단 [저장][알림 무시](수정 시트의 [수정 저장][항목 삭제]와 같은 배치·색), 무시 전 기존 확인 대화상자.
  - `calendar-view.tsx`: 대기 알림이 있을 때만 월 헤더 아래 "분류 대기 N건" 카드(선택 날짜 내역과 같은 행 모양, 3건 넘으면 "모두 보기"). 저장하면 기존과 같이 해당 날짜 선택·"저장 완료" 팝업, 무시하면 상단 안내 문구. 이미 처리된 알림이면 시트를 닫고 안내 후 목록을 다시 읽는다. 알림 시트가 열려 있으면 당겨서 새로고침을 막는다.
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 67개(63 → 67, 새 4개: 거래 저장의 알림 연결·409 변환·재전송·일반 저장 무영향, 무시 PATCH의 pending 조건·409·입력 검증, 목록의 pending 필터·금액 문자열 변환, 시트·폼의 VND 고정·오프라인 제외·캐시 없음), PWA 문법, build, 인증 설정, Origin 47개, intake 15개, 분류 대기 경로 세션 필요(토큰으로 열리지 않음), route 31개(25 → 31).
- 미실행: 실제 DB 트리거 동작(저장 → registered, 처리된 알림 저장 거부)과 운영 화면은 배포 후 대기 중인 Shopee 2건으로 확인한다. 화면 배치는 헤드리스 렌더링 테스트가 없어 소스 구조 테스트로만 확인했다. iPhone Safari·PWA 실기기 미검증.
- 운영 QA(사용자, 2026-11-03): 달력 탭 "분류 대기 2건" 표시, 1건 저장, 1건 알림 무시 모두 정상. 읽기 전용 조회로 첫 알림 `registered`, 둘째 알림 `dismissed` 확인(DB 트리거 첫 실제 동작 확인). 조회 시점에 `bank_notification_id`가 연결된 거래는 없었다. 같은 결제를 이미 손으로 입력한 거래(08:56, 22,000 VND, `머리띠`)가 있어 QA로 만든 거래를 지운 것으로 보인다(사용자 확인 필요). 거래를 지워도 알림은 registered로 남는 설계와 맞다.
- 사용자 질문: 시트의 소비일자가 `Nov 3, 2026`으로 보인다. 이번 변경은 날짜 칸(`<input type="date">`)과 `app/layout.tsx`(`lang="ko"`)·전역 CSS를 건드리지 않았다. 날짜 칸 코드는 `ada57c0` 이후 그대로이고 일반 입력·수정 시트와 같다. iOS 기본 날짜 칸은 표시 형식을 기기 언어·지역 설정으로 정한다(저장 값은 항상 `YYYY-MM-DD`).
- QA 거래 삭제(사용자 확인, 2026-11-03): 같은 결제를 이미 손으로 입력해 두어서 QA로 저장한 거래를 사용자가 지웠다.

### Task 51: 날짜 칸을 기기 언어와 관계없이 `yyyy-mm-dd`로 표시 (2026-11-03)

- 배경: iPhone 언어를 English로 바꾸자 날짜 칸이 `Nov 3, 2026`처럼 보인다. iOS 기본 날짜 칸은 기기 언어·지역 설정으로 형식을 정한다. 사용자가 기기 설정과 관계없이 날짜 입력 화면 전체를 `yyyy-mm-dd`로 보이게 해 달라고 요청했다.
- 범위: 공용 `components/ui/date-input.tsx`를 만들고 날짜 칸 5곳(소비 입력 시트, 수정 시트, 전기 입력, 전기 수정, 설정 탭 Excel 기간 시작·종료)을 바꾼다. 기본 날짜 선택기(iOS 휠)는 그대로 쓰고, 기본 칸의 글자만 투명하게 한 뒤 같은 자리에 `yyyy-mm-dd`를 겹쳐 보여준다. 저장 값·검증·포커스 이동(`useDateFieldSkip`)은 그대로다. 월 선택 칸(`type="month"`, 달력·분석 헤더)은 이번 범위에서 뺀다.
- 완료 기준: `npm run verify:isolated` 통과. 공용 칸을 직접 실행해 값이 `yyyy-mm-dd` 그대로 보이고, 빈 값은 `yyyy-mm-dd` 안내 글자, 기본 칸 글자는 투명, 겹친 글자는 터치를 막지 않음을 확인하는 도메인 테스트. 5곳 모두 공용 칸을 쓰고 `type="date"`를 직접 쓰지 않는지 확인.
- 결과: `components/ui/date-input.tsx`(`DateInput`, `formatDateInputDisplay`) 추가. 기본 `<input type="date">`는 그대로 두고 글자색만 투명(`color`, `-webkit-text-fill-color`)으로 했다. 같은 class를 받은 겹침 상자(`aria-hidden`, `pointer-events-none`, 테두리·배경 투명)가 값을 `yyyy-mm-dd`로, 빈 값은 회색 `yyyy-mm-dd`로, 비활성은 흐린 글자로 보여준다. 5곳을 `DateInput`으로 바꿨고 각 칸의 기존 class·속성(`min`/`max`, `aria-*`, `useDateFieldSkip`)은 그대로 넘긴다. 화면을 읽는 기능(VoiceOver)은 기본 칸 값을 읽는다.
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 68개(67 → 68, 새 테스트: 공용 칸 직접 실행으로 기본 칸 유지·글자 투명·값 변경 전달, 겹친 글자의 값·빈 값 안내·비활성·터치 통과·같은 상자 class, 5곳 사용·`type="date"` 직접 사용 없음·날짜 칸 건너뛰기 유지), PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 31개.
- 미실행: 실제 화면에서 겹친 글자 위치가 기본 칸과 정확히 맞는지는 헤드리스 렌더링 테스트가 없어 확인하지 못했다(iPhone Safari·PWA 실기기 미검증). 데스크톱 브라우저에서 키보드로 날짜 세그먼트를 직접 입력할 때는 입력 중인 세그먼트가 보이지 않고, 값이 완성되면 겹친 글자가 바뀐다.

### Task 52: 날짜 칸을 실제 글자 입력칸으로 바꾸기 (Task 51 겹침 방식 교체, 2026-11-03)

- 배경: Task 51 배포 후 사용자 확인. ① 겹친 글자가 어색하다: 휴대폰 화면에서는 `app/globals.css`가 입력칸 글자를 16px로 고정하는데, 겹친 글자는 입력칸이 아닌 일반 글자라 14px(`text-sm`)로 그려졌다. ② 데스크톱에서 키보드로 날짜를 입력할 수 없다(입력 중인 글자가 보이지 않음, 심각). 사용자가 형식을 직접 바꾸는 방법을 물었다. 기본 날짜 칸(`<input type="date">`)은 표시 형식을 정하는 속성이 없고 브라우저·기기 언어가 정한다. 그래서 보이는 칸을 실제 글자 입력칸으로 바꾼다. 월 선택 칸은 기기 설정 표시를 유지한다(사용자 결정).
- 범위: `components/ui/date-input.tsx`를 다시 쓴다. `lib/input/date-text.ts`(숫자 입력 → `yyyy-mm-dd` 자동 하이픈, 실제 날짜·`min`/`max` 검사) 추가. 호출 5곳은 `onChange(event)` 대신 `onValueChange(value)`로 바꾼다. 저장 값·검증 기준은 그대로다.
  - 보이는 칸은 항상 실제 `<input type="text">`라 다른 입력칸과 같은 글꼴·크기로 그려진다.
  - 터치 기기(`pointer: coarse`, iPhone): 지금처럼 칸을 누르면 iOS 날짜 휠이 뜬다(보이는 글자칸 위에 투명한 기본 날짜 칸). 키보드 ∨·∧ 건너뛰기도 기본 날짜 칸에 그대로 붙는다.
  - 마우스 기기(데스크톱): 글자칸에 숫자를 입력하면 `2026-11-03`처럼 하이픈이 자동으로 들어간다. 완성된 올바른 날짜만 반영하고, 칸을 벗어날 때 미완성이면 마지막 올바른 값으로 되돌린다. 오른쪽 달력 버튼으로 기본 선택기를 연다.
- 완료 기준: `npm run verify:isolated` 통과. 도메인 테스트: 날짜 글자 변환·검사 함수, 두 모드의 렌더 구조(보이는 칸이 실제 입력칸, 터치 모드의 투명 날짜 칸, 데스크톱 모드의 입력 반영·되돌림), 5곳 사용.
- 결과: `lib/input/date-text.ts`(`formatDateTextInput`, `isCalendarDate`, `parseDateText`) 추가, `components/ui/date-input.tsx`를 `DateInput`(기기 판별) / `TouchDateInput` / `TypedDateInput`으로 다시 썼다. 기기 판별은 `matchMedia("(pointer: coarse)")`(서버 렌더는 마우스 모드). 터치 모드는 투명한 기본 날짜 칸(`opacity-0`, 위에 겹침)이 터치·포커스·`useDateFieldSkip`을 받고, 아래 읽기 전용 글자칸(같은 class, `tabIndex=-1`, `aria-hidden`)이 값을 보여준다. 포커스되면 글자칸 테두리가 강조색이 된다. 마우스 모드는 글자칸(`inputMode="numeric"`, 최대 10자)에 입력하고, 달력 버튼은 숨긴 기본 날짜 칸의 `showPicker()`를 연다(지원하지 않으면 글자칸에 포커스). 호출 5곳은 `onValueChange(nextDate)`로 바꿨다. Task 51의 겹친 글자(`span`)와 글자 투명 처리는 없앴다. 월 선택 칸은 그대로다.
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 69개(68 → 69, Task 51 테스트를 2개로 교체: 날짜 글자 변환·실제 날짜·범위 검사 / 두 모드 렌더 구조·터치 모드 기본 칸이 포커스와 건너뛰기를 받음·보이는 칸이 실제 글자칸·데스크톱 입력은 완성된 올바른 날짜만 반영·범위 밖 거부·칸을 벗어나면 미완성 글자 버림·선택기 반영·5곳 사용·월 선택 칸 유지), PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 31개.
- 미실행: 실제 브라우저 확인(이 환경에 헤드리스 브라우저가 없고, 설치는 의존성·다운로드 변경이라 하지 않았다). 데스크톱 Chrome에서 글자 입력·달력 버튼, iPhone에서 휠 열림·글꼴은 배포 후 확인이 필요하다. iPhone Safari·PWA 실기기 미검증.

### Task 53: 날짜 칸 표시 변경 취소 (Task 51·52 원복, 2026-11-03)

- 배경: 사용자가 날짜 표시 변경을 취소하기로 했다. 기기 언어가 English이면 `Nov 3, 2026`처럼 보이는 기본 날짜 칸(`<input type="date">`)으로 되돌린다.
- 범위: Task 51(`09a8bdd`)·Task 52(`5abc943`)의 앱·테스트 변경만 되돌린다. 날짜 칸 5곳(소비 입력 시트, 수정 시트, 전기 입력·수정, 설정 탭 Excel 기간 시작·종료)과 `scripts/domain-smoke-test.cjs`를 `09a8bdd` 직전(`84714c5`의 부모 = Task 49 문서 커밋 `b1a9d57`) 상태로 복원하고, `components/ui/date-input.tsx`·`lib/input/date-text.ts`를 지운다. Task 49 기능(분류 대기)은 그대로다. TASKS의 Task 51·52 기록은 이력으로 남긴다.
- 완료 기준: 앱 코드가 `b1a9d57`과 같다(`git diff b1a9d57 -- app components lib scripts types` 비어 있음). `npm run verify:isolated` 통과.
- 결과: 날짜 칸 5곳이 다시 기본 `<input type="date">`를 직접 쓴다(표시 형식은 기기 언어·지역 설정을 따른다, 저장 값은 그대로 `YYYY-MM-DD`). `components/ui/date-input.tsx`·`lib/input/date-text.ts` 삭제, Task 51·52 도메인 테스트 제거. `git diff b1a9d57 -- app components lib scripts types`가 비어 있다.
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 67개(69 → 67, Task 49 시점과 같음), PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 31개.
- 미실행: 실기기 화면 확인(코드가 Task 49 배포 시점과 같아 그때와 같은 화면으로 돌아간다). iPhone Safari·PWA 실기기 미검증.

### Task 54: 알림 메모 바꾸기 규칙 (2026-11-03)

- 배경: 카드 승인 알림의 가맹점 문구(예: `Shopee`)가 그대로 메모가 된다. 사용자가 특정 문구가 들어 있으면 지정한 메모(예: `쇼피`)로 넣고 싶다고 요청했다.
- 범위:
  - 새 테이블 `bank_memo_rules`(포함 문구·메모, RLS, service role만). migration은 승인 후 적용.
  - `GET/POST /api/bank-memo-rules`, `DELETE /api/bank-memo-rules/[id]`(세션 필요). 같은 포함 문구(대소문자 무시)는 409.
  - 단축어 접수(`/api/bank-notifications/intake`): 카드 승인 알림의 가맹점 문구에 포함 문구가 있으면(대소문자·공백 차이 무시) 먼저 만든 규칙의 메모로 저장. 규칙 조회가 실패하면 원래 가맹점 문구로 저장하고 로그만 남긴다. 알림 원문(`raw_text`)은 그대로.
  - 계좌 출금·해석 불가 알림, 이미 들어온 대기 알림, 저장된 거래에는 적용하지 않는다.
  - 설정 탭에 "알림 메모 바꾸기" 칸(추가·삭제). `/api/settings`는 건드리지 않는다. localStorage 캐시는 늘리지 않는다.
- 완료 기준: `npm run verify:isolated` 통과. 도메인 테스트로 규칙 적용(대소문자, 먼저 만든 규칙 우선, 미일치 시 원래 문구), 접수 시 치환 저장·규칙 조회 실패 시 원래 문구, 규칙 API 입력 검증·409를 확인. route 테스트로 새 경로의 세션 필요(401)·입력 검증(400).
- 결과:
  - 새 파일: `supabase/migrations/20261103010000_bank_memo_rules.sql`(미적용), `lib/bank-notification/memo-rules.ts`(입력 검증·규칙 적용), `app/api/bank-memo-rules/route.ts`(GET·POST, 최대 100개), `app/api/bank-memo-rules/[id]/route.ts`(DELETE), `components/database/bank-memo-rules-section.tsx`(설정 탭 칸, "메모 검색" 아래).
  - 접수 경로: 카드 승인 알림일 때만 규칙을 한 번 더 읽는다(계좌 출금·해석 불가·무시 대상은 읽지 않음). 규칙 조회 실패 시 원래 문구로 저장(201).
  - `scripts/supabase-access-smoke-test.mjs` 확인 테이블에 `bank_memo_rules` 추가.
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 71개(67 → 71, 새 4개: 규칙 적용·입력 검증, 접수 시 치환·원문 유지·미일치·규칙 조회 실패·출금 알림 미조회, 규칙 API 400·409·개수 제한·삭제 404, 설정 칸이 캐시 없이 읽고 `/api/settings`를 건드리지 않음), PWA 문법, build, 인증 설정, Origin 47개, intake 15개, 새 경로 세션 필요(토큰으로 열리지 않음), route 36개(31 → 36).
- 운영 migration(2026-11-03, 사용자 승인·직접 실행): `db push`로 `20261103010000` 적용, `migration list`에서 local·remote 일치. `node scripts/supabase-access-smoke-test.mjs` 통과(`bank_memo_rules`: anonymous=denied:42501, service_role_count=0). `db advisors`에 새 테이블 관련 경고 없음.
- 미실행: 실제 DB의 대소문자 무시 중복 막기(`lower(keyword)` 고유 인덱스). 실제 알림으로 치환 확인. 화면 배치는 소스 구조 테스트로만 확인. iPhone Safari·PWA 실기기 미검증.
- 배포 순서: migration 먼저 적용하고 앱을 배포한다. 반대로 하면 설정 칸은 오류를 보여주고, 알림 접수는 원래 문구로 저장된다(알림은 잃지 않는다).

### Task 55: 알림 메모 바꾸기 칸의 설명·예시 문구 삭제 (2026-11-03)

- 배경: 사용자가 설정 탭 "알림 메모 바꾸기"의 설명 문구와 입력칸 예시 문구(`예: shopee`, `예: 쇼피`)를 지워 달라고 요청했다.
- 범위: `components/database/bank-memo-rules-section.tsx`에서 제목 아래 설명 문단과 두 입력칸의 `placeholder`만 지운다. 제목·입력칸 이름표(포함 문구·바꿀 메모)·동작은 그대로.
- 완료 기준: `npm run verify:isolated` 통과.
- 결과: 설명 문단과 두 입력칸의 예시 문구를 지웠다. 제목 "알림 메모 바꾸기", 이름표 "포함 문구"·"바꿀 메모", 추가·삭제 동작은 그대로다.
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 71개, PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 36개.
- 미실행: 화면 확인(소스 변경만, 헤드리스 렌더링 테스트 없음). iPhone Safari·PWA 실기기 미검증.

### Task 56: 알림 메모 바꾸기 규칙에 카테고리 지정 (2026-11-04)

- 배경: 단축어로 들어온 알림은 입력 시트가 기본 카테고리(식비)로 열린다. 사용자가 메모 바꾸기 규칙에 카테고리도 지정해, 규칙에 걸린 알림은 그 카테고리로 입력되게 해 달라고 요청했다.
- 범위:
  - 새 migration `20261104000000_bank_rule_category.sql`: `bank_memo_rules.category`, `bank_notifications.category`(둘 다 null 허용, 6개 카테고리 CHECK). 기존 행은 null(= 식비 기본). 적용은 승인 후.
  - 규칙 API: POST가 선택 입력 `category`를 받는다(없으면 null, 정해진 카테고리가 아니면 400). GET·POST 응답에 `category`.
  - 접수(`intake`): 카드 승인 알림이 규칙에 걸리면 규칙의 메모와 카테고리를 함께 저장한다. 규칙에 카테고리가 없거나, 걸리지 않거나, 규칙 조회가 실패하면 null.
  - 분류 대기 목록 GET이 `category`를 돌려주고, 입력 시트는 값이 있으면 그 카테고리로, 없으면 식비로 열린다(사용자가 바꿀 수 있다).
  - 설정 탭 "알림 메모 바꾸기": 포함 문구·바꿀 메모 아래 카테고리 칩(기본 식비), 목록에 카테고리 표시.
  - 이미 들어온 대기 알림·저장된 거래·기존 규칙은 바꾸지 않는다. `/api/settings`·localStorage 캐시는 건드리지 않는다.
- 완료 기준: `npm run verify:isolated` 통과. 도메인 테스트로 규칙 적용 결과의 카테고리, 접수 시 카테고리 저장(일치·미일치·조회 실패·출금), 규칙 API 카테고리 검증·저장, 대기 목록 변환, 시트의 초기 카테고리를 확인. route 테스트로 잘못된 카테고리 400.
- 결과:
  - 새 파일: `supabase/migrations/20261104000000_bank_rule_category.sql`(미적용).
  - `lib/bank-notification/memo-rules.ts`: `applyMemoRules`가 `{ memo, category }`를 돌려준다(저장된 값이 정해진 카테고리가 아니면 null). `validateMemoRuleInput`이 선택 입력 카테고리를 검증, `isSpendingCategory` 추가.
  - `app/api/bank-memo-rules/route.ts`: 카테고리 읽기·저장. `app/api/bank-notifications/intake/route.ts`: 규칙의 카테고리를 알림에 저장. `app/api/bank-notifications/route.ts`·`lib/bank-notification/pending.ts`: 대기 목록에 `category`.
  - `use-spending-form.ts`: 선택 옵션 `initialCategory`(기본 식비). `calendar-quick-add-sheet.tsx`: 알림에 카테고리가 있으면 그 값으로 연다.
  - `bank-memo-rules-section.tsx`: 카테고리 칩(기본 식비, 추가 후 식비로 되돌림), 목록에 `포함 문구 → 메모 · 카테고리`(카테고리 없는 기존 규칙은 표시 없음).
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 72개(71 → 72, 새 1개: 대기 알림 카테고리 변환·시트 초기 카테고리 / 기존 테스트 보강: 규칙 적용 카테고리·잘못된 저장값 무시, 입력 검증, 접수 시 카테고리 저장·미일치·조회 실패·출금은 null, 규칙 API 카테고리 저장·생략 시 null·잘못된 값 400, 대기 목록이 category를 읽음, 설정 칸 칩), PWA 문법, build, 인증 설정, Origin, intake 15개, route 37개(36 → 37).
- 운영 migration(2026-11-04, 사용자 직접 실행): 첫 `db push`는 pooler 접속 시간 초과(`auth_query secret check timed out`)로 실패, 적용되지 않음을 `migration list`로 확인. 재실행으로 `20261104000000` 적용, `migration list`에서 local·remote 일치. 두 테이블에 `category`(null 허용) 칸 확인. `node scripts/supabase-access-smoke-test.mjs` 통과(`bank_memo_rules` anonymous=denied:42501, `bank_notifications` anonymous=denied:42501). `db advisors` 경고 없음.
- 미실행: 실제 알림으로 카테고리 확인, 화면 배치는 소스 구조 테스트로만 확인. iPhone Safari·PWA 실기기 미검증.
- 읽기 전용 조회(사용자 실행, 2026-11-04): 최근 알림 4행 모두 `category` null. `Google One`(2026-11-03 14:07:02+00)은 migration 적용(2026-11-04) 전에 접수돼 null이 맞고, 출금 알림은 설계상 규칙을 적용하지 않는다. 규칙에 걸린 카드 결제가 규칙의 메모·카테고리로 저장되는지는 여전히 미확인.
- **배포 순서: migration을 반드시 먼저 적용한다.** 앱을 먼저 배포하면 알림 접수가 없는 `category` 칸에 쓰다가 500이 나서 알림을 잃는다. 분류 대기 목록과 설정 칸도 오류가 난다.

### Task 57: 알림 메모 바꾸기 규칙 수정 (2026-11-04)

- 배경: 규칙은 추가·삭제만 돼서, 기존 규칙에 카테고리를 붙이거나 문구를 고치려면 지우고 다시 만들어야 했다. 사용자가 휴지통 아이콘 옆에 수정 아이콘을 두어 규칙을 고칠 수 있게 해 달라고 요청했다.
- 범위:
  - `PATCH /api/bank-memo-rules/[id]`(세션 필요): 포함 문구·바꿀 메모·카테고리를 받아 바꾼다. 검증은 추가와 같다(400). 같은 포함 문구(대소문자 무시)는 409, 없는 규칙은 404. `created_at`은 바꾸지 않아 규칙 우선순위(먼저 만든 규칙 우선)는 그대로다.
  - 설정 탭 "알림 메모 바꾸기": 각 규칙 줄의 휴지통 버튼 왼쪽에 수정(연필) 버튼. 누르면 그 줄이 포함 문구·바꿀 메모 입력칸과 카테고리 칩, [수정 저장][취소]로 바뀐다. 카테고리가 없는 기존 규칙은 식비가 골라진 채 열린다. 한 번에 한 규칙만 고친다.
  - 규칙은 접수할 때만 적용하므로 이미 들어온 대기 알림·저장된 거래는 바뀌지 않는다. DB 구조는 바꾸지 않는다(migration 없음).
- 완료 기준: `npm run verify:isolated` 통과. 도메인 테스트로 PATCH 저장 값·우선순위 유지(created_at 미변경)·409·404·입력 검증 400, 설정 칸의 수정 버튼 위치·PATCH 호출. route 테스트로 PATCH 입력 검증(400)·세션 필요(401).
- 결과:
  - `app/api/bank-memo-rules/[id]/route.ts`: PATCH 추가(`validateMemoRuleInput` 재사용, `user_id is null` 조건, 23505 → 409, 0행 → 404, 응답 `{ rule }`).
  - `components/database/bank-memo-rules-section.tsx`: 연필 버튼(`Pencil`, 휴지통 왼쪽), 줄 안에서 고치는 입력칸·카테고리 칩·[수정 저장][취소]. 저장 중에는 다른 줄의 수정·삭제 버튼을 막는다. 수정 중이면 당겨서 새로고침을 막는다. 404면 목록에서 빼고 안내한다. 입력칸 class를 상수로 묶었다(모양은 그대로).
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 74개(72 → 74, 새 2개: PATCH 저장 값·created_at 미변경·`user_id` 조건·409·404·400 5종 / 설정 칸 연필 버튼이 휴지통 바로 앞·PATCH 호출·카테고리 없는 규칙은 식비로 열림·수정 칩), PWA 문법, build, 인증 설정, Origin 47개, intake 15개, 새 PATCH 경로 세션 필요(토큰으로 열리지 않음), route 41개(37 → 41).
- 미실행: 운영 DB에서 실제 수정·대소문자만 다른 문구로 바꿀 때 409. 화면 배치는 소스 구조 테스트로만 확인. iPhone Safari·PWA 실기기 미검증.

### Task 58: customize 규칙 삭제 확인·저장 완료 팝업·제목 변경 (2026-11-04)

- 배경: 사용자 요청. 규칙 삭제 전에 확인을 받고, 규칙 추가·수정 저장이 끝나면 "저장 완료" 팝업을 띄우고, 설정 탭 칸 제목 "알림 메모 바꾸기"를 "customize"로 바꾼다.
- 범위: `components/database/bank-memo-rules-section.tsx`만. 휴지통 → 기존 `ConfirmDialog`(포함 문구·바꿀 메모·카테고리 표시, 기본 포커스 취소). 추가·수정 저장 성공 → 기존 `TransactionSaveCompletePopup`(제목 "저장 완료", 둘 다 같은 팝업). 성공 안내 문구(StatusMessage)는 팝업으로 대체, 오류 안내는 그대로. API·DB 변경 없음.
- 완료 기준: `npm run verify:isolated` 통과. 소스 구조 테스트로 제목, 휴지통이 확인 대화상자를 열고 삭제는 확인에서만 하는지, 추가·수정 모두 같은 팝업을 띄우는지 확인.
- 결과: 칸 제목 "customize". 휴지통을 누르면 "이 규칙을 삭제할까요?" 확인 대화상자(삭제해도 이미 들어온 알림·저장된 거래는 바뀌지 않음 안내), [삭제]를 눌러야 지운다. 규칙 추가·수정 저장 성공 시 "저장 완료" 팝업(누르면 닫힘). 확인 대화상자가 열려 있으면 당겨서 새로고침을 막는다. 삭제 성공 안내("규칙을 지웠습니다.")와 오류 안내는 그대로.
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 75개(74 → 75, 새 1개: 제목·삭제 확인 경로·두 저장의 같은 팝업), PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 화면 배치(대화상자·팝업 위치)는 소스 구조 테스트로만 확인. 같은 방식의 전기 탭 대화상자·팝업과 같은 위치(앱 화면 전체)에 뜨는 구조다. iPhone Safari·PWA 실기기 미검증.

### Task 59: 통화 선택을 설정 탭에서 계산 탭 맨 아래로 이동 (2026-11-04)

- 배경: 사용자 요청. 설정 탭 맨 위의 "통화 선택" 칸을 계산 탭의 가장 아래로 옮긴다.
- 범위:
  - 통화 선택 칸(저장된 통화·환율 표시, 수정·저장, 통화 검색, 로컬 QA 안내)을 새 컴포넌트 `components/settings/currency-selection-section.tsx`로 분리해 계산 탭(`exchange-calculator.tsx`) 맨 아래에 둔다. 동작·문구·저장 경로(`updateSelectedCurrency` → `/api/settings`)는 그대로.
  - 설정 탭에서는 통화 선택 칸을 뺀다. 통화가 바뀌면(이제 다른 탭에서 바뀔 수 있다) 설정 탭의 Excel 미리보기·검색 결과·안내를 비운다(예전 저장 직후 동작과 같다).
  - 하단 탭·API·DB·`/api/settings`·캐시는 바꾸지 않는다.
- 완료 기준: `npm run verify:isolated` 통과. 소스 구조 테스트로 계산 탭 맨 아래에 통화 선택 칸, 설정 탭에 통화 선택 칸이 없음, 통화가 바뀌면 설정 탭 미리보기·검색을 비우는지 확인.
- 결과:
  - 새 파일 `components/settings/currency-selection-section.tsx`: 설정 탭에 있던 통화 선택 칸을 그대로 옮겼다(문구·버튼·검색·저장 경로 동일). 저장 결과 안내("기준 통화를 …로 변경했습니다." / 오류)는 이 칸 안에 표시한다. 당겨서 새로고침 막기(수정 중·저장 중)도 이 칸이 가진다.
  - `exchange-calculator.tsx`: 환차익/손 계산 칸 아래, 탭 맨 끝에 `<CurrencySelectionSection />`.
  - `database-view.tsx`: 통화 선택 칸과 관련 state·함수를 뺐다. 첫 칸이 "메모 검색"이 되어 위쪽 구분선을 뺐다. 탭은 숨겨져도 화면에 남아 있으므로, 통화가 바뀌면 렌더 중 한 번 Excel 미리보기·확인 체크·안내·검색 결과를 비운다(예전 저장 직후와 같은 동작).
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 76개(75 → 76, 새 1개: 계산 탭 마지막 요소가 통화 선택 칸·환차익 칸 뒤, 칸의 저장 경로·검색·새로고침 막기, 설정 탭에 통화 선택 없음, 통화 변경 시 미리보기·검색 비움), PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 화면 배치는 소스 구조 테스트로만 확인(헤드리스 렌더링 없음). iPhone Safari·PWA 실기기 미검증.
- 배포(2026-11-03, 사용자 승인): `9b00ea0`(앱)·`9a8a4d2`(docs) push. CI Quality run `41640863815` success, Vercel `dpl_5bFkB8S7rjeGKvShLkPURRZJMqeS` Ready·production, `9a8a4d2` 커밋 상태 일치. smoke: `/login` 200, `/` 307, `/api/transactions` 401, `/manifest.webmanifest` 200, `/sw.js` 200.

### Task 60: 설정 탭 customize를 한 줄로 줄이고 시트에서 편집 (2026-11-04)

- 배경: customize(메모 바꾸기 규칙) 칸이 설정 탭에서 너무 많은 자리를 차지한다. 사용자가 설정 탭에서는 "customize"를 눌러 팝업 창에서 작업하도록 바꿔 달라고 요청했다.
- 범위: `components/database/bank-memo-rules-section.tsx`만.
  - 설정 탭에는 `customize · 규칙 N개 ›` 한 줄(버튼)만 둔다. 규칙 개수는 지금처럼 설정 탭을 열 때 한 번 읽어 보여준다(불러오는 중·불러오지 못함 표시).
  - 누르면 아래에서 올라오는 시트(소비 수정 시트와 같은 방식: 키보드가 열리면 보이는 영역에 맞춤, 시트 안 스크롤, 포커스 가두기)에서 기존의 추가 폼·규칙 목록·연필 수정·휴지통 삭제를 그대로 한다.
  - 저장하지 않은 입력(추가 칸의 포함 문구·바꿀 메모, 바뀐 수정 내용)이 있을 때 닫기(X·Esc)를 누르면 "입력한 내용을 버릴까요?" 확인을 받는다. 입력이 없으면 바로 닫는다. 저장·삭제 중에는 닫지 않는다.
  - 삭제 확인 대화상자·"저장 완료" 팝업은 시트 위에 뜬다. API·DB·`/api/settings`·캐시는 바꾸지 않는다.
- 완료 기준: `npm run verify:isolated` 통과. 소스 구조 테스트로 설정 탭 한 줄 버튼과 개수 표시, 시트 안의 추가·수정·삭제 경로 유지, 닫기 전 버림 확인, 대화상자·팝업이 시트 안에 뜨는지 확인.
- 결과:
  - `bank-memo-rules-section.tsx`를 둘로 나눴다. `BankMemoRulesSection`(설정 탭)은 규칙을 한 번 읽고 `customize · 규칙 N개 ›` 한 줄 버튼만 그린다(읽는 중 "불러오는 중", 실패 "불러오지 못함"). `BankMemoRulesSheet`는 누르면 열리고, 기존 추가 폼·목록·연필 수정·휴지통 삭제를 그대로 담는다. 규칙 목록은 부모가 갖고 있어 시트에서 추가·수정·삭제하면 줄의 개수도 바로 바뀐다.
  - 시트는 소비 수정 시트와 같은 구조(`absolute inset-0` 오버레이, `useModalDialogFocus`·`useKeyboardViewport`·`useKeepFocusedFieldVisible`, 안쪽 스크롤)이고 제목 "customize"와 닫기(X) 버튼이 있다.
  - 닫기(X·Esc): 저장·삭제 중에는 막는다. 추가 칸에 공백이 아닌 입력이 있거나, 수정 중인 규칙의 값이 원래와 다르면 "입력한 내용을 버릴까요?" 확인(추가 중인 규칙 `문구 → 메모`, 수정 중인 규칙 이름 표시, [취소][버리기]). 입력이 없으면 바로 닫는다. 시트를 닫으면 입력은 비워진다.
  - 삭제 확인·저장 완료 팝업·버림 확인은 시트 대화상자 밖, 같은 오버레이 안에 떠서 시트 위에 보인다(소비 수정 시트의 삭제 확인과 같은 위치).
  - 규칙을 읽지 못했으면 시트 안에 오류를 계속 보여주고 "등록된 규칙이 없습니다."는 띄우지 않는다.
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 77개(76 → 77, 새 1개: 한 줄 버튼·개수 문구, 부모에 폼·대화상자 없음, 시트 구조·포커스·키보드 처리, 닫기 조건과 버림 확인, 대화상자·팝업이 시트 위에 뜨는 위치 / 기존 Task 56–58 테스트를 새 구조에 맞게 고침), PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 화면 배치와 시트 열고 닫기는 소스 구조 테스트로만 확인(헤드리스 렌더링 없음). iPhone Safari·PWA 실기기에서 키보드가 열렸을 때 시트 동작은 검증하지 않았다.
- 실기기 확인(사용자, 2026-11-04): 안내한 순서(키보드가 열렸을 때 시트 동작, 입력이 있을 때 버림 확인, 입력이 없을 때 바로 닫기, 규칙 수정 중 닫기, 저장·삭제 팝업 위치)로 iPhone에서 확인했고, 사용자가 통과를 알렸다.
- 배포(2026-11-03, 사용자 승인): `517ae48`(앱)·`49f4ce1`(docs) push. CI Quality run `41642097144` success, Vercel `dpl_7EWbpAm1UoEWct2AeDQ5n3yFjngJ` Ready·production, `49f4ce1` 커밋 상태 일치. smoke: `/login` 200, `/` 307, `/api/transactions` 401, `/api/bank-memo-rules` 401, `/manifest.webmanifest` 200, `/sw.js` 200.

### Task 61: customize 저장 팝업 설명 문구 삭제·설정 탭 맨 위로 이동 (2026-11-04)

- 배경: 사용자 요청. customize 규칙 추가·수정 저장 팝업의 "규칙이 저장되었습니다. 다음에 들어오는 알림부터 적용됩니다." 문구를 지우고, 설정 탭에서 customize 줄을 메모 검색 자리(탭 맨 위)로 옮긴다.
- 범위: `bank-memo-rules-section.tsx`(팝업 설명 없음, 맨 위라 위쪽 구분선 제거), `transaction-save-complete-popup.tsx`(설명을 `null`로 주면 설명 줄을 그리지 않음, 기본값·다른 화면은 그대로), `database-view.tsx`(customize → 메모 검색 순서, 메모 검색에 위쪽 구분선). API·DB 변경 없음.
- 완료 기준: `npm run verify:isolated` 통과. 소스 구조 테스트로 팝업 문구 없음, 설정 탭 첫 칸이 customize인지 확인.
- 결과: customize 저장 팝업은 체크 아이콘과 "저장 완료" 제목만 보인다(`description={null}`). `TransactionSaveCompletePopup`은 설명이 `null`이면 설명 줄을 그리지 않고, 생략하면 기본 문구("소비 내역이 기록되었습니다.")를 그대로 쓴다(달력·전기 탭은 변화 없음). 설정 탭 순서는 customize → 메모 검색 → 거래 데이터 관리 …, customize 위쪽 구분선을 빼고 메모 검색에 구분선을 붙였다.
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 77개(기존 Task 58 테스트에 팝업 문구 없음·`description={null}`·팝업의 설명 생략 처리·설정 탭 첫 칸 customize 확인 추가), PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 화면 배치는 소스 구조 테스트로만 확인. iPhone Safari·PWA 실기기 미검증.

### Task 62: 설정 탭 "특정 기간" 시작일·종료일 칸이 iPhone에서 겹치는 문제 (2026-11-04)

- 배경: 사용자 제보. 설정 탭 거래 데이터 관리에서 "특정 기간"을 고르면 iPhone에서 시작일과 종료일 칸이 겹쳐 보인다.
- 원인: iPhone Safari의 기본 날짜 칸(`<input type="date">`)은 기본 모양(`appearance`)일 때 글자 폭만큼의 최소 너비를 가지고 `w-full`보다 좁아지지 않는다. 두 칸을 담은 `label`도 최소 너비가 자동(`min-width: auto`)이라 2열 격자 칸(약 170px)보다 넓어져 옆 칸 위로 넘친다. 휴대폰 화면에서는 입력칸 글자가 16px로 고정돼(`app/globals.css`) 더 넓어진다. 같은 모양으로 두 날짜 칸을 나란히 둔 전기 탭과 달력·수정 시트의 날짜 칸은 `appearance-none`·`min-w-0`가 있어 겹치지 않는데, 설정 탭 두 칸에만 빠져 있었다.
- 범위: `components/database/database-view.tsx`의 시작일·종료일 `label`에 `min-w-0`, `input`에 `min-w-0 appearance-none`. 2열 격자는 전기 탭과 같이 `grid-cols-[minmax(0,1fr)_minmax(0,1fr)]`로 명시. 동작·값은 그대로.
- 완료 기준: `npm run verify:isolated` 통과. 소스 구조 테스트로 앱의 모든 날짜 칸이 `appearance-none`·`min-w-0`를 가지는지, 설정 탭 두 칸의 `label`이 `min-w-0`인지 확인.
- 결과: 설정 탭 시작일·종료일 칸에 전기 탭 날짜 칸과 같은 처리를 넣었다(`label` `block min-w-0`, `input` `min-w-0 appearance-none`, 격자 `grid-cols-[minmax(0,1fr)_minmax(0,1fr)]`). 이제 두 칸은 각자 열 너비 안에서 줄어든다. 날짜 선택 방식·저장 값·기간 검증은 그대로.
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 78개(77 → 78, 새 1개: 앱의 날짜 칸 6개 모두 `appearance-none`·`w-full`, 설정 탭 두 칸의 `label`·`input`·격자), PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: iPhone Safari·PWA 실기기에서 겹침이 사라졌는지는 확인하지 않았다(같은 처리의 전기 탭 칸이 겹치지 않는 것을 근거로 함). 헤드리스 렌더링 테스트 없음.
- 실기기 확인(사용자, 2026-11-04): iPhone에서 시작일·종료일 칸이 더 이상 겹치지 않는 것을 확인했다.
- 배포(Task 61·62, 2026-11-03, 사용자 승인): `4fc6c78`(Task 61 앱)·`a5ad32c`(Task 62 앱)·`78b481d`(docs) push. CI Quality run `41646319378` success, Vercel `dpl_2dY74WRwgc6SEPuu7vA43A3YArBD` Ready·production, `78b481d` 커밋 상태 일치. smoke: `/login` 200, `/` 307, `/api/transactions` 401, `/api/bank-memo-rules` 401, `/manifest.webmanifest` 200, `/sw.js` 200.

### Task 63: 설정 탭 customize 이름을 "Customize"로, 규칙 개수를 아이콘 배지로 표시 (2026-11-04)

- 배경: 사용자 요청. 설정 탭 한 줄 버튼의 "customize"를 "Customize"로 바꾸고, 오른쪽 "규칙 N개 ›" 글자를 아이콘으로 바꿔 더 잘 보이게 한다.
- 범위: `components/database/bank-memo-rules-section.tsx`(설정 탭 줄 제목과 시트 제목 "Customize", 개수 표시를 목록 아이콘 + 개수 배지로, 불러오는 중·실패 상태에도 아이콘), `scripts/domain-smoke-test.cjs`(구조 테스트 갱신). API·DB·`/api/settings`·캐시 변경 없음.
- 완료 기준: `npm run verify:isolated` 통과. 소스 구조 테스트로 제목 "Customize", 배지 아이콘·개수, 화면 낭독기용 "규칙 N개" 문구, 상태별 표시 확인.
- 결과: 설정 탭 줄 제목과 시트 제목을 "Customize"로 바꿨다. 오른쪽 "규칙 N개" 글자 대신 초록 배지(목록 아이콘 `ListChecks` + `N개`, 앱 강조색 배경)를 두고, 화살표를 조금 키워 회색으로 바꿨다. 불러오는 중에는 도는 아이콘 + "불러오는 중", 실패하면 경고 아이콘 + 빨간 "불러오지 못함"으로 보인다. 화면 낭독기는 배지를 "규칙 N개"로 읽는다(숨긴 "규칙 " 문구). 동작·API·DB는 그대로.
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 78개(기존 Task 57·58·60 테스트를 새 제목·아이콘 import·배지 구조·상태별 아이콘에 맞게 고침, 소문자 "customize" 화면 문구가 남지 않았는지 확인), PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 배지 모양은 소스 구조 테스트로만 확인(헤드리스 렌더링 없음).
- 배포(2026-11-03, 사용자 승인): `5c60ff6`(앱)·`a7b3984`(docs) push. CI Quality run `41649434422` success, Vercel `dpl_DT1UV4VaamFyFidiH5rfwQ261eXW` Ready·production, `a7b3984` 커밋 상태 일치. smoke: `/login` 200, `/` 307, `/api/transactions` 401, `/api/bank-memo-rules` 401, `/manifest.webmanifest` 200, `/sw.js` 200.
- 실기기 확인(사용자, 2026-11-04): iPhone에서 배지 모양을 확인했다.
- docs 배포(2026-11-04, 사용자 승인): `5c0ef87`(Task 63 배포·실기기 확인 기록) push. CI Quality run `41756620057` success, Vercel `dpl_A8aGVKP4y9S37nSHq5ouhxAp9BaT` Ready·production, 커밋 상태 일치. smoke: `/login` 200, `/` 307, `/api/transactions` 401, `/api/bank-memo-rules` 401, `/manifest.webmanifest` 200, `/sw.js` 200.

### Task 64: 전체 검토 결과 수정 — 전기 단가 저장·수정 환율·재전송 응답·메모 검색 (2026-11-04)

- 배경: 사용자 요청으로 전체 검토한 결과 5건. 사용자 결정: 거래 수정은 저장 당시 환율을 쓴다(D-014), 메모 검색은 통화와 관계없이 찾는다.
- 범위:
  1. `app/api/settings/route.ts`: 소수 자릿수 0인 통화(VND·KRW·JPY 등) 전기 단가 검사식이 `/^\\d{1,18}$/`(글자 `\d`를 찾음)로 잘못돼 저장이 항상 400. `/^\d{1,18}$/`로 고친다(2026-10-14 `65894e8`부터).
  2. `app/api/transactions/[id]/route.ts`: 수정 시 요청의 `inputToKrw`를 쓰지 않고 저장된 환율(`input_to_krw`, 없으면 VND는 `vnd_to_krw`·KRW는 1)만 쓴다. 입력 통화는 저장된 통화와 같아야 한다(다르면 400). 클라이언트는 `inputToKrw`를 보내지 않는다.
  3. `app/api/transactions/route.ts`: 같은 요청 ID 재전송 확인 조회가 실패하면 성공처럼 응답하지 않고 500.
  4. `app/api/transactions/search/route.ts`: 검색어의 `\`·`%`·`_`를 글자로 찾는다(이스케이프). `*`(PostgREST가 `%`로 바꾸는 글자)가 있으면 한 글자 와일드카드로 보낸 뒤 서버에서 실제 포함 여부로 다시 거른다.
  5. 같은 파일: `input_currency` 조건을 빼 통화와 관계없이 메모로 찾는다. 클라이언트는 `currency`를 보내지 않는다.
  - DB·migration·`/api/settings` 응답 형태·캐시 변경 없음.
- 완료 기준: `npm run verify:isolated` 통과. 도메인 테스트로 VND·USD 전기 단가 저장, 수정 시 요청 환율 무시·통화 변경 400, 재전송 확인 실패 500, 검색어 이스케이프·`*` 처리·통화 조건 없음을 확인.
- 결과:
  1. 전기 단가 검사식을 `/^\d{1,18}$/`로 고쳤다. VND·KRW·JPY 같은 소수 없는 통화로 단가를 저장할 수 있다. 저장된 단가·기존 전기 기록은 바뀌지 않는다.
  2. 거래 수정(`PATCH /api/transactions/:id`)은 요청 본문의 `inputToKrw`를 읽지 않는다. 저장된 `input_to_krw`(없으면 VND는 `vnd_to_krw`, KRW는 1)로만 금액을 검증·저장한다. 저장된 통화와 다른 통화로 고치려 하면 400 "입력 통화는 수정할 수 없습니다."(수정 시트는 원래 통화를 바꾸지 못한다). `use-transaction-edit.ts`는 환율을 보내지 않는다.
  3. 거래 저장 재전송(같은 요청 ID 23505)에서 기존 거래 확인 조회가 실패하면 500 "소비 내역 저장 여부를 확인하지 못했습니다."로 응답한다(예전에는 `{ transaction: { id } }` 성공 응답).
  4. 새 파일 `lib/transactions/memo-search.ts`: `toMemoLikePattern`이 `\`·`%`·`_`를 역슬래시로 이스케이프하고 `*`를 `_`로 바꾼다. 검색어에 `*`가 있으면 `memoMatchesKeyword`(대소문자 무시 포함 검사)로 결과를 다시 거른다.
  5. 메모 검색에서 `input_currency` 조건과 `currency` 검사를 뺐다. 설정 탭은 `memo`만 보낸다. 결과 줄은 거래마다 원래 입력 통화로 금액을 보여준다(기존 표시 그대로).
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 82개(78 → 82, 새 4개: VND·JPY·USD 전기 단가 저장과 자릿수 초과 400, 수정 시 요청 환율 무시·다른 환율 금액 400·통화 변경 400·옛 VND 거래, 재전송 확인 실패 500·정상 재전송 200, 검색어 이스케이프·`*` 재필터·통화 조건 없음), PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 운영 DB에서 이스케이프한 검색어(`50\%`)가 PostgREST·Postgres ILIKE에서 글자 그대로 동작하는지는 mock으로만 확인(Postgres 기본 이스케이프 문자가 `\`인 것을 근거로 함). `*`가 들어간 검색은 50건을 가져온 뒤 거르므로 결과가 50건보다 적게 나올 수 있다. 운영에서 전기 단가 저장(VND), 특수문자·다른 통화 메모 검색은 사용자 QA 전.
- 배포(2026-11-04, 사용자 승인): `97c9c52`(앱)·`f95e3b5`(docs) push. CI Quality run `41758225153` success, Vercel `dpl_p3kKYZg9H5mYJLgn4e1wVMX5pNqQ` Ready·production, `f95e3b5` 커밋 상태 일치. smoke: `/login` 200, `/` 307, `/api/transactions` 401, `/api/bank-memo-rules` 401, `/manifest.webmanifest` 200, `/sw.js` 200.
- 운영 QA(사용자, 2026-11-04): 전기 탭 VND 단가 저장 성공, 설정 탭 메모 검색에서 `30%`처럼 특수문자가 든 검색어 검색 성공, 다른 통화로 입력한 거래도 함께 검색됨. 거래 수정 저장(저장 당시 환율 사용)은 아직 사용자 확인 전. 이때 나온 후속 요청(검색 결과 비우기, 단가 Enter 저장)은 Task 65.
- 운영 QA 추가(사용자, 2026-11-04): 거래 수정 저장(저장 당시 환율 사용)이 정상인 것을 확인했다. Task 64 운영 QA 4건 모두 통과.

### Task 65: 메모 검색창 지우기(x)로 결과 비우기 · 전기 단가 Enter 저장 (2026-11-04)

- 배경: 사용자 운영 QA(Task 64) 후 요청. (1) 설정 탭 메모 검색에서 결과를 확인한 뒤에도 결과 목록이 남는다. 검색창의 x(지우기) 버튼을 누르면 결과가 사라지게 한다. (2) 전기 탭 단가 수정 중 값을 입력하고 Enter를 누르면 저장되게 한다.
- 범위: `components/database/database-view.tsx`(검색어가 비면 결과·상태를 비우고, 늦게 도착한 이전 검색 응답은 버린다), `components/electric/electric-view.tsx`(단가 칸을 폼으로 감싸 Enter로 저장, 한글 입력 조합 중 Enter는 무시), `scripts/domain-smoke-test.cjs`(구조 테스트). API·DB·`/api/settings` 변경 없음.
- 완료 기준: `npm run verify:isolated` 통과. 소스 구조 테스트로 검색어가 비면 결과를 비우는지, 단가 저장이 폼 제출로 동작하는지 확인.
- 결과:
  1. 메모 검색창을 비우면(검색창의 x 버튼, 또는 글자를 모두 지움) 검색 결과·"검색 결과가 없습니다."·상태 문구가 사라진다(`clearSearch`). 검색 중에 비우면 늦게 도착한 이전 응답은 요청 번호(`searchRequestSeq`)로 걸러 버리므로 결과가 다시 나타나지 않는다. 검색어가 빈 상태에서는 수정·삭제·Excel 반영 후 결과 갱신 요청을 보내지 않는다.
  2. 전기 단가 칸을 폼으로 감쌌다. "수정"을 누른 뒤 값을 입력하고 Enter를 누르면 저장 버튼과 똑같이 저장된다. 저장 중이거나 수정 중이 아니면 Enter는 아무것도 하지 않는다. 한글 조합 중 Enter·길게 눌러 반복되는 Enter는 무시한다(전기 기록 수정 칸과 같은 처리). "수정" 버튼은 `type="button"`이라 폼을 제출하지 않는다.
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 83개(82 → 83, 새 1개: 검색어가 비면 결과를 비우는지·늦은 응답 버림·단가 폼 제출·조합 중 Enter 무시·제출 버튼 1개), PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 소스 구조 테스트로만 확인(헤드리스 렌더링 없음). Enter 저장은 데스크톱 환경용이다(사용자 확인: 데스크톱에서 Enter를 눌렀고 iPhone은 고려하지 않는다). iPhone Safari에서 검색창 x 버튼이 입력 이벤트를 보내 결과가 사라지는지는 실기기에서 확인하지 않았다.
- 배포(2026-11-04, 사용자 승인): `e7d30f3`(Task 64 배포 기록 docs)·`fd9ec95`(앱)·`f83a5b0`(docs) push. CI Quality run `41760036618` success, Vercel `dpl_B3JWvgDLpstReRG4K2rDX1Dpd3N8` Ready·production, `f83a5b0` 커밋 상태 일치. smoke: `/login` 200, `/` 307, `/api/transactions` 401, `/api/bank-memo-rules` 401, `/manifest.webmanifest` 200, `/sw.js` 200.
- 운영 QA(사용자, 2026-11-04): 설정 탭 메모 검색창의 x를 누르면 검색 결과가 사라지는 것, 데스크톱에서 전기 단가 입력 후 Enter로 저장되는 것을 확인했다.
- docs 배포(2026-11-04, 사용자 승인): `50c0039`(Task 65 배포·Task 64-65 운영 QA 기록) push. CI Quality run `41760892691` success, Vercel `dpl_Dy4GviPkrmVqcb2hyVd2hgEc1U38` Ready·production, `50c0039` 커밋 상태 일치. smoke: `/login` 200, `/` 307, `/api/transactions` 401, `/api/bank-memo-rules` 401, `/manifest.webmanifest` 200, `/sw.js` 200.

### Task 66: 의존성 업데이트 — next 16.4.5, @supabase/supabase-js 2.118.0 (2026-11-04)

- 배경: 사용자 요청(승인). 인수인계서의 낮은 우선순위 항목.
- 범위: `package.json`·`package-lock.json`만. `next` 16.4.3 → 16.4.5, `eslint-config-next` 16.4.3 → 16.4.5(`next`와 같은 버전 유지), `@supabase/supabase-js` ^2.105.4 → ^2.118.0. 앱 코드·DB 변경 없음.
- 완료 기준: `npm run verify:isolated` 통과, `npm audit --omit=dev` 0건.
- 결과: `next`·`eslint-config-next`를 16.4.5(정확한 버전 고정 유지), `@supabase/supabase-js`를 ^2.118.0으로 올렸다. 앱 코드는 바꾸지 않았다.
- 검증: `npm run verify:isolated` exit 0(build는 Next.js 16.4.5로 실행). lint, 도메인 83개, PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개. `npm audit --omit=dev` 0건.
- 미실행: 운영 Supabase와 실제로 연결해 새 supabase-js로 읽기·쓰기하는 확인은 배포 후에만 가능하다(로컬 테스트는 mock 사용). `npm install` 중 `unrs-resolver` postinstall 스크립트가 허용 목록에 없다는 경고가 나왔다(eslint 계열 개발 의존성, 동작에는 영향 없음).
- 배포(2026-11-04, 사용자 승인): `a727466`(의존성)·`f680e9b`(docs) push. CI Quality run `41761877954` success, Vercel `dpl_eVrNzHRifcbZChrQYr9B9pZrRWT1` Ready·production, `f680e9b` 커밋 상태 일치. smoke: `/login` 200, `/` 307, `/api/transactions` 401, `/api/bank-memo-rules` 401, `/manifest.webmanifest` 200, `/sw.js` 200.

### Task 67: 앱 복귀 시 환율·달력 갱신, 월 칸 비우기 방어, 오프라인 대기열 막힘 해소 (2026-11-04)

- 배경: 사용자 요청. 화면 코드 검토 제안 1~4번(5번 달력 1000행 확인은 하지 않음).
- 범위:
  1. `components/settings/app-settings-provider.tsx`, `components/forms/use-spending-form.ts`: 앱이 다시 보이거나 입력 시트를 열 때, 환율을 받은 지 1분이 넘었으면 다시 받는다. 다시 받는 동안에는 온라인 저장을 막는다(옛 환율로 저장 방지).
  2. `components/calendar/calendar-view.tsx`, `components/analytics/analytics-view.tsx`: 월 칸 값이 `YYYY-MM`이 아니면(비우기 등) 무시한다.
  3. `lib/pwa/transaction-outbox.ts`, `public/sw.js`, `app/api/transactions/offline-sync/route.ts`, `components/pwa/*`: 서버가 받지 않는 항목(400)은 건너뛰고 나머지를 계속 동기화한다. 서버는 환율 없음은 503, 금액 계산 불가는 400으로 답한다. 저장할 수 없는 항목은 내용과 함께 보여 주고 사용자가 확인한 뒤 지울 수 있게 한다.
  4. `components/calendar/calendar-view.tsx`, `lib/calendar/date.ts`: 앱이 다시 보일 때 날짜가 바뀌었으면 "오늘" 표시를 갱신하고, 이번 달 내역을 다시 불러온다.
  - DB·migration·`/api/settings` 서버 처리 변경 없음.
- 완료 기준: `npm run verify:isolated` 통과. 도메인 테스트로 각 항목 확인.
- 결과:
  1. 환율: 설정 provider가 마지막으로 환율을 받은 시각을 기억한다. 앱이 다시 보일 때(`visibilitychange`)와 달력 입력·알림 등록 시트를 열 때, 받은 지 1분(`RATE_REFRESH_AFTER_MS`)이 넘었으면 `/api/settings`를 다시 부른다. 다시 받는 동안은 저장 버튼이 꺼지고 환율 칸이 "조회 중"으로 보이며, Enter로 제출해도 "최신 환율을 확인하는 중입니다."로 막는다. 새 환율이 오면 원화 금액은 파생값이라 바로 바뀐다. 오프라인 보관은 환율을 쓰지 않으므로 막지 않는다. 첫 조회 전과 로컬 QA 스냅샷 모드에서는 다시 부르지 않는다.
  2. 달력·분석 탭 월 칸: 값이 `YYYY-MM`이 아니면(지우기 등으로 빈 값) 무시하고 보던 달을 그대로 둔다. 예전에는 달력이 그리는 중 오류로 멈추고, 분석은 "년 NaN월"과 400 요청을 보냈다.
  3. 오프라인 대기열: 서버는 그 통화의 환율이 없으면 503(다음에 다시 시도), 금액을 원화·동 정수로 환산할 수 없으면(예: 1동 → 0원) 400으로 답한다(예전에는 처리하지 못한 예외·DB 오류로 500). 화면·서비스 워커 동기화는 400 항목을 남겨 둔 채 다음 항목을 계속 보낸다(401·5xx·네트워크 오류는 예전처럼 멈추고 다음에 다시 시도). 저장하지 못한 항목은 상단 안내에 날짜·카테고리·금액·메모와 서버 사유를 보여 주고, "지우기"를 누르고 확인 창에서 승인해야만 기기에서 지운다. 서비스 워커가 400 항목을 만나면 `OUTBOX_REJECTED`를 보내 화면이 다시 동기화해 사유를 받는다.
  4. 달력 "오늘": `today`를 상태로 두고, 앱이 다시 보일 때 날짜가 바뀌었으면 갱신한다. 보던 달이 이전 "이번 달"이었으면 새 이번 달로, 선택이 이전 "오늘"이었으면 새 오늘로 옮긴다. 1분 넘게 가려졌다가 다시 보이면 이번 달 내역을 다시 불러온다. `buildCalendarDays`는 오늘 날짜를 인자로 받는다(기본값은 그대로 현재 날짜).
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 88개(83 → 88, 새 5개: 환율 재조회·저장 차단 구조, 빈 월 값 무시, 오늘 갱신과 `buildCalendarDays` 오늘 인자, offline-sync 503·400·201(mock 환율), 서비스 워커가 400 항목을 남기고 뒤 항목 2건을 저장(가짜 IndexedDB로 실제 실행)·화면 대기열 구조·확인 후 지우기), PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: iPhone 설치형 앱에서 백그라운드 복귀 시 `visibilitychange`가 오는지, 월 칸 "지우기" 동작은 실기기에서 확인하지 않았다(헤드리스 렌더링 없음). 화면 쪽 대기열 동기화(`transaction-outbox.ts`)는 IndexedDB가 없어 소스 구조 테스트로만 확인했다(같은 처리의 서비스 워커는 실제 실행). 운영 `/api/settings` 호출이 복귀마다(1분 넘게 가려진 경우) 1번 늘고, 그만큼 `exchange_rate_logs` 행도 늘어난다.
- 실기기 QA(사용자, 2026-11-06, iPhone): 앱 복귀 후 환율·달력 갱신과 월 칸 "지우기" 동작 통과. 위 "미실행" 항목은 이 확인으로 해소.
- 배포(2026-11-04, 사용자 승인): `04a3ee0`(앱)·`3f958b3`(docs) push. CI Quality run `41763005169` success, Vercel `dpl_9EHL59CrLcZVuE9ZrpvGCcpXm8oC` Ready·production, `3f958b3` 커밋 상태 일치. smoke: `/login` 200, `/` 307, `/api/transactions` 401, `/api/bank-memo-rules` 401, `/manifest.webmanifest` 200, `/sw.js` 200(새 `OUTBOX_REJECTED` 처리 포함).
- 운영 QA(사용자, 2026-11-04):
  1. 앱 복귀 시 환율 갱신: 통과.
  2. 월 선택 칸: 연도·월 칸이 지워지지 않아 "빈 값" 경우는 확인하지 못했다. "99"·"88" 같은 값을 입력하면 빈 달력이 나타났고 화면은 멈추지 않았다(그 값이 데이터가 없는 다른 달로 바뀐 것으로 봄). 사용자 판단으로 통과 처리.
  3. 오프라인 대기열(1동 건은 저장 불가로 남고 정상 건은 저장, 확인 후 지우기): 통과.
  4. 자정 이후 "오늘" 갱신: 실기기로 확인하지 않고 사용자 판단으로 확인 처리. 문제가 생기면 그때 고친다.
- docs 배포(2026-11-04, 사용자 승인): `5383e07`(Task 67 배포·운영 QA 기록) push. CI Quality run `41764425425` success, Vercel `dpl_14r8iuQ3TMRnHNAH5cfKpPaBbspK` Ready·production, 커밋 상태 일치. smoke: `/login` 200, `/` 307, `/api/transactions` 401, `/api/bank-memo-rules` 401, `/manifest.webmanifest` 200, `/sw.js` 200.

### Task 68: 전기 탭 최신 환율로 저장 · 오늘 날짜 갱신 · 단위·날짜 표기 (2026-11-04)

- 배경: 사용자 요청(전체 검토 제안 A-1, C-2, B-4 중 전기 탭 부분 채택).
- 범위: `components/electric/electric-view.tsx`, `scripts/domain-smoke-test.cjs`.
  1. 전기 탭이 처음 열 때 한 번만 받은 환율(`apiExchangeRateProvider`)로 계량기를 저장하던 것을 설정 provider 환율로 바꾼다. 탭을 다시 열 때 환율이 1분 넘었으면 다시 받고, 다시 받는 동안에는 저장을 막는다.
  2. 기본 일자를 상태로 두고, 앱이 다시 보일 때 날짜가 바뀌었으면 갱신한다. 1분 넘게 가려졌다가 다시 보이면 전기 기록을 다시 불러온다.
  3. 단가 단위 `/ kW` → `/ kWh`. 기록 목록 날짜를 `formatDateLabel`로 표시.
  - API·DB·`/api/settings` 서버 처리 변경 없음.
- 완료 기준: `npm run verify:isolated` 통과. 소스 구조 테스트로 provider 환율 사용·재조회·저장 차단·날짜 갱신 확인.
- 결과:
  1. 전기 탭이 탭을 처음 열 때 한 번만 받던 환율(`apiExchangeRateProvider.getVndKrwRate`)을 없앴다. 계량기를 저장할 때는 설정 provider의 VND 환율(`ratesToKrw.VND`)을 보낸다. 탭이 다시 보일 때 환율을 받은 지 1분(`RATE_REFRESH_AFTER_MS`)이 넘었으면 다시 받는다(앱 복귀는 provider가 이미 처리). 다시 받는 동안에는 저장 버튼이 꺼지고 "환율 확인 중"으로 보인다. Enter로 제출해도 "최신 환율을 확인하는 중입니다."로 막는다.
  2. 기본 일자를 상태(`todayValue`)로 둔다. 앱이 다시 보일 때 날짜가 바뀌었으면 갱신한다. 일자 칸이 이전 오늘 그대로였을 때만 새 오늘로 옮기고, 사용자가 고른 날짜는 그대로 둔다. 달이 바뀌었거나 1분 넘게 가려졌다가 다시 보이면 전기 기록·요약을 다시 불러온다.
  3. 단가 단위 표기를 `/ kWh`로 바꿨다. 기록 목록 날짜는 "11월 4일 (수)" 형식(`formatDateLabel`)으로 보여 준다.
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 89개(88 → 89, 새 1개: 마운트 시 1회 환율 조회 제거·탭 표시 시 재조회·조회 중 저장 차단·provider 환율 저장·오늘 갱신·단위·날짜 표기), PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 소스 구조 테스트로만 확인했다(헤드리스 렌더링 없음). iPhone 설치형 앱에서 자정을 넘긴 뒤 복귀하는 경우는 실기기에서 확인하지 않았다. 전기 탭을 열 때 환율이 1분 넘었으면 `/api/settings` 호출이 1번 늘어난다.
- 실기기 QA(사용자, 2026-11-06, iPhone): 자정을 넘긴 뒤 앱 복귀 동작 통과. 위 "미실행" 항목은 이 확인으로 해소.

### Task 69: 달력 선택 날짜 합계 · 완료 문구 자동 사라짐 · 메모 검색 결과 날짜 표기 (2026-11-04)

- 배경: 사용자 요청(전체 검토 제안 B-2, B-5 중 달력 부분, B-4 중 설정 탭 부분 채택).
- 범위: `components/calendar/calendar-view.tsx`, `components/database/database-view.tsx`, `scripts/domain-smoke-test.cjs`.
  1. 달력 선택 날짜 제목 옆에 그날 건수·합계(달력 머리글과 같은 표시 통화)를 보여 준다.
  2. 달력의 "삭제 완료"·"알림을 무시했습니다." 같은 완료 문구는 3초 뒤 사라진다. 조회 오류 문구는 그대로 남는다.
  3. 설정 탭 메모 검색 결과 날짜를 `formatDateLabel`로 표시한다.
  - API·DB 변경 없음. 금액은 기존 `sumTransactions`(화면 환산만)로 계산한다.
- 완료 기준: `npm run verify:isolated` 통과. 소스 구조 테스트로 확인.
- 결과:
  1. 달력 선택 날짜 제목 오른쪽에 "3건 · 1,250,000 VND"처럼 그날 건수·합계를 보여 준다. 표시 통화는 달력 머리글과 같다(VND/KRW 전환 따름). 금액은 기존 `sumTransactions` 화면 환산이며 저장값은 바꾸지 않는다. 내역이 없는 날과 불러오는 중에는 표시하지 않는다.
  2. 달력의 완료 문구(`editMessage`: "삭제 완료", "알림을 무시했습니다." 등)는 3초 뒤 사라진다. 달력 조회 오류(`query.error`)는 타이머와 관계없이 남는다.
  3. 설정 탭 메모 검색 결과 날짜를 "11월 4일 (수)" 형식으로 보여 준다. 올해가 아니면 "2025년 12월 31일 (수)"처럼 연도를 붙인다.
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 90개(89 → 90, 새 1개: 선택 날짜 합계 계산·표시, 완료 문구 타이머·오류 문구 유지, 검색 결과 날짜 표기·다른 해 연도 표시), PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 소스 구조 테스트로만 확인했다(헤드리스 렌더링 없음). 긴 금액(예: 9자리 VND)과 함께 쓸 때 390px 폭에서 제목과 합계가 한 줄에 들어가는지는 화면으로 확인하지 않았다.

### Task 70: 분석 탭 일평균·지난달 대비 · 상세 날짜 표기 · 완료 문구 자동 사라짐 (2026-11-04)

- 배경: 사용자 요청(전체 검토 제안 B-3 채택, B-4·B-5 중 분석 탭 부분 채택).
- 범위: 새 파일 `lib/analytics/comparison.ts`, `components/analytics/analytics-view.tsx`, `scripts/domain-smoke-test.cjs`.
  1. 총 소비 아래에 "일평균 ○○ · 지난달 대비 +12%"를 한 줄로 보여 준다. 이번 달은 오늘까지의 날 수로 일평균을 내고, 지난달 1일~오늘 날짜(같은 기간)와 비교한다. 지나간 달은 달 전체, 미래 달은 표시하지 않는다. 지난달 금액이 0이면 "기록 없음".
  2. 지난달 데이터를 한 번 더 조회한다(`/api/transactions/analytics`, 기존 API). 이전 월로 넘어가면 같은 주소라 캐시를 쓴다.
  3. 카테고리 상세 날짜를 `formatDateLabel`로 표시. "수정 완료"·"삭제 완료"는 3초 뒤 사라진다.
  - 차트·범례·API·DB 변경 없음. 금액은 화면 환산만 하고 과거 거래는 재계산하지 않는다(D-014, D-028).
- 완료 기준: `npm run verify:isolated` 통과. 도메인 테스트로 비교 기간·증감률·일평균 반올림 확인.
- 결과:
  1. 분석 탭 총 소비 아래에 "일평균 ○○ · 지난달 같은 기간 대비 +12%"(지나간 달은 "지난달 대비")를 한 줄로 보여 준다. 이번 달은 오늘 날짜만큼의 날 수로 일평균을 내고, 지난달 1일~오늘 날짜의 소비와 비교한다(예: 11월 4일이면 10월 1~4일과 비교). 지나간 달은 달 전체 날 수와 지난달 전체로 계산한다. 미래 달은 표시하지 않는다. 지난달 금액이 0이면 "지난달 기록 없음"으로 표시한다. 지난달 조회가 진행 중이거나 실패하면 비교를 숨기고 일평균만 보여 준다.
  2. 계산은 새 파일 `lib/analytics/comparison.ts`에서 BigInt로 한다. 증감률은 정수 % 반올림, 일평균은 통화 소수 자릿수에서 반올림한다(VND 정수, USD 2자리). 표시 통화 전환(VND/KRW)을 따르며 화면 환산만 하고 저장값은 바꾸지 않는다.
  3. 지난달은 기존 `/api/transactions/analytics`를 한 번 더 부른다. 거래를 수정·삭제하면 이번 달과 함께 다시 불러온다.
  4. 카테고리 상세 날짜를 "10월 1일 (목)" 형식으로 보여 준다. "수정 완료"·"삭제 완료"는 3초 뒤 사라진다. 차트·범례는 바꾸지 않았다.
- 검증: `npm run verify:isolated` exit 0. lint, 도메인 91개(90 → 91, 새 1개: 이번 달·지난 달·2월·미래 달 비교 기간, 같은 기간 합계·KRW 저장값 사용, 증감률 반올림·0 처리·소수 통화, 일평균 반올림, 화면 연결 구조). 기존 분석 렌더링 테스트는 상세 날짜 표기 변경에 맞춰 기대값을 `formatDateLabel` 결과로 바꾸고, react mock에 `useEffect`를 추가했다. PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 화면은 소스 구조 테스트로만 확인했다(헤드리스 렌더링 없음). 분석 탭을 열거나 달을 옮길 때마다 지난달 조회가 1번 늘어난다(이전 월로 넘어가면 그 응답을 캐시로 다시 쓴다). 운영 응답 시간은 측정하지 않았다. 지난달 비교 금액은 거래별 저장값을 지금 환율로 화면 환산한 것이라, VND/KRW가 아닌 통화 거래가 섞이면 환율 변동만큼 차이가 날 수 있다(기존 합계 표시와 같은 방식).

### Task 71: 계산 탭 환율 새로고침 버튼 크기 · 오류 화면 (2026-11-04)

- 배경: 사용자 요청(전체 검토 제안 C-4, B-6 채택).
- 범위: `components/forms/exchange-calculator.tsx`(새로고침 버튼 29px → 44px), 새 파일 `app/error.tsx`·`app/not-found.tsx`·`app/global-error.tsx`·`components/layout/error-screen.tsx`, `scripts/domain-smoke-test.cjs`.
  - 오류 화면: 한국어 문구, "다시 시도"(Next.js 16.4의 `retry`)·"처음으로" 버튼. 오류 내용(메시지·스택)은 화면에 보이지 않는다. 모바일 컨테이너 폭 유지.
  - API·DB 변경 없음.
- 완료 기준: `npm run verify:isolated` 통과(build에서 오류 화면 컴파일). 소스 구조 테스트로 확인.
- 결과:
  1. 계산 탭 환율 새로고침 버튼을 29px에서 44px(`h-11 w-11`, 다른 버튼과 같은 크기)로 키웠다. 아이콘은 13px → 16px.
  2. 오류 화면 3개를 추가했다. 모두 앱과 같은 모바일 폭(최대 402px)에 한국어로 보여 준다.
     - `app/error.tsx`: 화면을 그리다 오류가 나면 "화면을 표시하지 못했습니다". "다시 시도"는 그 화면을 다시 그리고, "처음으로"는 첫 화면으로 간다.
     - `app/global-error.tsx`: 최상위 레이아웃 오류용으로, html·body를 직접 둔다.
     - `app/not-found.tsx`: 없는 주소일 때 "없는 화면입니다"와 "처음으로"를 보여 준다.
     - 오류 내용(메시지·스택·digest)은 화면에 보이지 않고 브라우저 콘솔에만 남긴다. 공통 틀은 `components/layout/error-screen.tsx`다.
  - Next.js 16.4 문서(`node_modules/next/dist/docs`)에 따라 다시 시도 함수는 `reset`이 아니라 `retry`를 쓴다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0. lint, 도메인 92개(91 → 92, 새 1개: 버튼 크기, 오류 화면 client 선언·`retry`·처음으로 링크·오류 내용 비노출·global-error html/body·없는 주소 화면), PWA 문법, build(오류 화면 컴파일 포함), 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 오류 화면이 실제로 뜨는 상황(렌더링 중 예외)은 만들어 보지 않았다(헤드리스 렌더링 없음). 비로그인 상태에서 없는 주소를 열면 로그인 화면으로 먼저 가는지, 없는 주소 화면이 뜨는지는 운영에서 확인하지 않았다.
- 배포(Task 68~71, 2026-11-04, 사용자 승인): `d27b7d6`(Task 67 docs 배포 기록)·`cfefce6`(앱, Task 68~71)·`67fe2f6`(docs) push. CI Quality run `41768800354` success, Vercel `dpl_85HhVuKQYPycCWNCGs1NzUe6cXWo` Ready·production, `67fe2f6` 커밋 상태 일치. smoke: `/login` 200, `/` 307, `/api/transactions` 401, `/api/bank-memo-rules` 401, `/manifest.webmanifest` 200, `/sw.js` 200. 비로그인 상태에서 없는 주소(`/no-such-page`)를 열면 307로 `/login?next=%2F`에 간다(없는 주소 화면은 로그인한 뒤에만 보인다).
- 운영 QA(사용자, 2026-11-04): 전기 탭(최신 환율 저장 대기·`/ kWh`) 확인, 계산 탭 환율 새로고침 버튼 확대 확인. 달력 선택 날짜 합계·삭제 알림, 분석 일평균·비교 줄은 표기 변경 요청 → Task 72.

### Task 72: 달력 선택 날짜 합계 두 통화 표기 · 삭제 완료 팝업 · 분석 일평균 줄 축약 표기 (2026-11-04)

- 배경: 사용자 운영 QA(Task 69·70) 후 요청.
- 범위: `components/calendar/calendar-view.tsx`, `components/transactions/transaction-save-complete-popup.tsx`, `components/analytics/analytics-view.tsx`, `lib/analytics/comparison.ts`, `scripts/domain-smoke-test.cjs`.
  1. 달력 선택 날짜 합계: "2건 · 84,555 VND / 4,414 KRW". 달력 통화가 KRW면 "2건 · 4,414 KRW / 84,555 VND". 설정 통화가 KRW라 전환할 통화가 없으면 KRW 하나만.
  2. 달력에서 거래를 삭제하면 저장·수정 완료와 같은 팝업으로 "삭제 완료"를 보여 준다(휴지통 아이콘). 기존 "삭제 완료" 문구는 팝업으로 대체.
  3. 분석 총 소비 아래 줄: "3,722k VND / 193k KRW · +1%". KRW 선택 시 "193k KRW / 3,722k VND · +1%". 일평균 두 통화를 달력 칸과 같은 축약 표기(`formatCalendarAmount`)로, 증감률은 표시 통화 기준.
  - API·DB 변경 없음. 화면 환산만.
- 완료 기준: `npm run verify:isolated` 통과. 도메인·구조 테스트로 표기 확인.
- 결과:
  1. 달력 선택 날짜 합계를 두 통화로 보여 준다. 표시 통화가 앞에 온다: "2건 · 84,555 VND / 4,414 KRW", KRW 선택 시 "2건 · 4,414 KRW / 84,555 VND". 설정 통화가 KRW면 KRW만 보인다. 두 금액 모두 기존 `sumTransactions` 화면 환산이다(KRW는 저장된 `amount_krw` 합계).
  2. 달력에서 거래를 삭제하면 저장·수정 완료와 같은 팝업에 "삭제 완료 / 소비 내역이 삭제되었습니다."를 휴지통 아이콘(`Trash2`, lucide-react)과 함께 띄운다. 팝업을 먼저 띄우고 내역을 다시 불러온다. 기존 "삭제 완료" 문구는 없앴다. `TransactionSaveCompletePopup`에 `icon` 속성을 추가했고, 생략하면 기존 체크 아이콘이다(다른 화면은 바뀌지 않음). 추가 요청(사용자)으로 분석 탭의 거래 삭제, 전기 탭의 계량기 기록 삭제도 같은 팝업("삭제 완료", 휴지통 아이콘)으로 알린다. 분석은 팝업을 먼저 띄우고 이번 달·지난달을 다시 불러오며, 전기는 기존 위쪽 "삭제 완료" 문구를 팝업으로 바꿨다.
  3. 분석 총 소비 아래 줄을 "3,722k VND / 193k KRW · +1%"(KRW 선택 시 "193k KRW / 3,722k VND · +1%")로 바꿨다. "일평균"과 "지난달 같은 기간 대비" 글자는 뺐다. 두 통화 일평균은 달력 칸과 같은 축약 표기(`formatCalendarAmount`: VND는 천 단위 k, KRW는 1,000 이상 k·1,000,000 이상 M)를 쓴다. 증감률은 표시 통화 기준이다. 지난달 기록이 없거나 아직 조회 중이면 % 없이 일평균만 보인다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0. 도메인 94개(92 → 94, 새 2개: 분석·전기 삭제 팝업, 그리고 축약 표기, 통화 순서, KRW 전용 설정, 0%·% 없음, 달력 두 통화 합계, 삭제 팝업·아이콘·순서). Task 70 테스트의 줄 구조 검사는 새 구조(`averageLine`)로 바꿨고, 분석 렌더링 테스트의 mock에 `Trash2`·팝업을 추가했다. PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 소스 구조·도메인 테스트로만 확인했다(헤드리스 렌더링 없음). 분석 탭 수정 완료는 요청 범위 밖이라 예전처럼 문구로 알린다. 390px 폭에서 두 통화 합계가 날짜 제목과 한 줄에 들어가는지는 화면으로 확인하지 않았다. 축약 표기는 반올림이라 표시값과 실제 합이 조금 다를 수 있다(예: 3,722,600 → 3,723k).
- 배포(2026-11-04, 사용자 승인): `4599c46`(앱)·`bb8540f`(docs) push. CI Quality run `41770933809` success, Vercel `dpl_5RJSjTbN3cM7rzugkb1dmBaeLhZC` Ready·production, `bb8540f` 커밋 상태 일치. smoke: `/login` 200, `/` 307, `/api/transactions` 401, `/api/bank-memo-rules` 401, `/manifest.webmanifest` 200, `/sw.js` 200.

### Task 73: 삭제 팝업 붉은 아이콘 · 삭제 확인창 보조문구 제거 · 계산 탭 새로고침 아이콘 축소 · 달력 월 합계 두 통화 · 분석 일평균 전체 금액 · 분석 카테고리 상세 요약 (2026-11-04)

- 배경: 사용자 운영 QA(Task 72) 후 요청.
- 범위: `components/transactions/transaction-save-complete-popup.tsx`, `components/ui/confirm-dialog.tsx`, `components/transactions/transaction-edit-sheet.tsx`, `components/electric/electric-view.tsx`, `components/forms/exchange-calculator.tsx`, `components/calendar/calendar-view.tsx`, `components/analytics/analytics-view.tsx`, `lib/analytics/comparison.ts`, `scripts/domain-smoke-test.cjs`.
  1. 달력·분석·전기 삭제 완료 팝업의 휴지통 아이콘을 붉은색으로.
  2. 소비 내역·계량기 기록 삭제 확인창의 보조문구("삭제하면 되돌릴 수 없습니다" 등)를 없애고 창 크기를 줄인다.
  3. 계산 탭 환율 새로고침 버튼을 "환율 상태" 글자 높이만큼으로 줄인다.
  4. 달력 총 소비 아래에 다른 통화 합계(분석 일평균 줄 서식). KRW 선택 시 KRW가 위, 설정 통화가 아래.
  5. 분석 총 소비 아래 줄을 전체 금액 "1,007,333 VND / 52,333 KRW"로, 증감률 제거.
  6. 분석 카테고리 상세 제목 옆에 "1건 · 84,000 VND / 4,385 KRW"(달력 날짜 합계와 같은 방식).
  - API·DB 변경 없음. 화면 환산만.
- 완료 기준: `npm run verify:isolated` 통과. 도메인·구조 테스트로 표기 확인.
- 결과:
  1. 삭제 완료 팝업(달력·분석·전기)의 휴지통 아이콘을 붉은색(`bg-red-50 text-red-600`, 삭제 확인창 아이콘과 같은 색)으로 바꿨다. `TransactionSaveCompletePopup`에 `tone` 속성(`"default"`/`"danger"`)을 추가했고, 저장·수정 완료는 기존 색 그대로다.
  2. 소비 내역·계량기 기록 삭제 확인창의 보조문구를 없앴다. `ConfirmDialog`의 `description`을 생략할 수 있게 하고, 생략하면 제목 아래 바로 대상 목록이 와서 창 높이가 줄어든다(문구 줄 + 위아래 여백 약 1줄 반). 스크린리더 설명은 대상 목록을 읽는다. 다른 확인창(분류 대기 지우기, 규칙 삭제, 입력 버리기)은 문구를 유지한다.
  3. 계산 탭 환율 새로고침 버튼을 44px에서 "환율 상태" 글자 줄 높이인 20px(아이콘 14px)로 줄였다. 누르는 범위는 보이지 않는 영역으로 44px를 유지한다.
  4. 달력 총 소비 아래에 다른 통화 합계를 전체 금액으로 보여 준다(분석 일평균 줄과 같은 `text-xs text-white/80`). VND 선택 시 "31,220,598 VND" 아래 "1,618,045 KRW", KRW 선택 시 KRW 아래 설정 통화. 설정 통화가 KRW면 한 줄만.
  5. 분석 총 소비 아래 줄을 전체 금액 일평균 "1,007,333 VND / 52,333 KRW"(KRW 선택 시 "52,333 KRW / 1,007,333 VND")로 바꾸고 증감률을 뺐다. 증감률에만 쓰던 지난달 조회(`previousQuery`)와 `getChangePercent`·축약 표기 함수도 없앴다. 분석 탭을 열 때 요청이 1번 줄어든다.
  6. 분석 카테고리 상세 제목 옆에 "2건 · 84,000 VND / 4,385 KRW"를 달력 선택 날짜 합계와 같은 함수(`sumTransactions`)·서식으로 보여 준다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0. 도메인 95개(94 → 95, 새 1개: 팝업 붉은 아이콘, 확인창 문구 제거·설명 연결, 일평균 전체 금액·KRW 순서·KRW 전용·소수 통화·미래 달, 달력 월 두 통화 합계 구조, 분석 카테고리 상세 합계 렌더링 "2건 · 84,000 VND / 4,385 KRW"). Task 70~72 테스트를 새 동작(지난달 조회 없음, 20px 버튼, `tone`)에 맞게 고쳤다. PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 소스 구조·도메인 테스트로만 확인했다(헤드리스 렌더링 없음). 390px 폭에서 카테고리 상세 합계가 "식비 상세"와 한 줄에 들어가는지는 화면으로 확인하지 않았다. 20px 버튼의 넓힌 터치 영역은 실기기에서 확인하지 않았다.
- 화면 QA(사용자, 2026-11-06): 390px 한 줄 배치와 iPhone 버튼 터치 영역 통과. 위 "미실행" 항목은 이 확인으로 해소.
- 배포(2026-11-04, 사용자 승인): `c24551b`(앱)·`3b010b0`(docs, Task 72 배포 기록 포함) push. CI Quality run `41773447243` success, Vercel `dpl_9KPwKuENVKXqXeb4QbBJx4sG5NdY` Ready·production, `3b010b0` 커밋 상태 일치. smoke: `/login` 200, `/` 307, `/api/transactions` 401, `/api/bank-memo-rules` 401, `/manifest.webmanifest` 200, `/sw.js` 200.
- 운영 QA(사용자, 2026-11-04): Task 73 전체 통과. 분석 일평균 주거 제외·계산 탭 환율 상태 배치 변경 요청 → Task 74.

### Task 74: 분석 일평균에서 주거 제외 · 계산 탭 환율 상태 글자·새로고침 버튼 배치 (2026-11-04)

- 배경: 사용자 운영 QA(Task 73) 후 요청(스크린샷 참조).
- 범위: `components/analytics/analytics-view.tsx`, `components/forms/exchange-calculator.tsx`, `scripts/domain-smoke-test.cjs`.
  1. 분석 총 소비 아래 일평균(두 통화 모두)에서 "주거" 카테고리 금액을 뺀다. 총 소비 금액은 그대로.
  2. "환율 상태" 글자를 카드 세로 가운데에 두고 "정상" 칸 높이만큼 키운다. 새로고침 버튼은 글자 오른쪽에 같은 줄로, "정상" 칸 높이와 같은 크기.
  - API·DB 변경 없음.
- 완료 기준: `npm run verify:isolated` 통과. 일평균은 렌더링 테스트로, 배치는 구조 테스트로 확인.
- 결과:
  1. 일평균을 "주거"를 뺀 거래로 계산한다(`DAILY_AVERAGE_EXCLUDED_CATEGORY`). 예: 10월 식비 3,100,000 + 주거 31,000,000 VND → 총 소비 34,100,000 VND, 일평균 "100,000 VND / 5,200 KRW". 주거만 있는 달은 "0 VND / 0 KRW". 날 수(이번 달은 오늘까지)는 그대로.
  2. 카드를 세로 가운데 정렬(`items-center`)로 바꾸고 "환율 상태"(14px → 18px, 줄 높이 28px)와 새로고침 버튼(20px → 28px, 아이콘 16px)을 한 줄에 뒀다. 28px는 오른쪽 "정상" 칸(글자 20px + 위아래 여백 8px) 높이다. 누르는 범위는 보이지 않는 영역으로 44px. "갱신 완료/실패" 알림은 줄 아래에 겹쳐 띄워 가운데 정렬이 흔들리지 않게 했다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0. 도메인 96개(95 → 96, 새 1개: 주거 제외 일평균 렌더링 두 통화·총 소비 포함·주거만 있는 달, 환율 상태 가운데 정렬·글자 크기·버튼 28px·아이콘 16px). Task 71·72 테스트를 새 버튼 크기·일평균 대상에 맞게 고쳤다. PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 화면은 구조 테스트로만 확인했다(헤드리스 렌더링 없음). 390px 폭에서 "환율 상태" 18px와 버튼이 오른쪽 환율 칸과 겹치지 않는지는 계산으로만 확인했다(왼쪽 여유 약 130px, 사용 약 108px).
- 배포(2026-11-04, 사용자 승인): `07850b1`(앱)·`6b73448`(docs) push. CI Quality run `41775087626` success, Vercel `dpl_6VoE7LRNwmcAbDBuUdVGpEhJLWhK` Ready·production, `6b73448` 커밋 상태 일치. smoke: `/login` 200, `/` 307, `/api/transactions` 401, `/api/bank-memo-rules` 401, `/manifest.webmanifest` 200, `/sw.js` 200.
- 운영 QA(사용자, 2026-11-04): 계산 탭 환율 상태 배치, 분석 카테고리 상세 합계 확인. 분석 일평균은 "기타"를 포함하는 지금 방식 유지로 결정(달력 색상 기준 D-025와 달리 주거만 제외).

### Task 75: 분석 탭 수정 완료 팝업 · 지난달 비교 잔여 코드 정리 (2026-11-04)

- 배경: 사용자 요청(추가 점검 제안 채택).
- 범위: `components/analytics/analytics-view.tsx`, `lib/analytics/comparison.ts`, `scripts/domain-smoke-test.cjs`.
  1. 분석 탭에서 거래를 수정하면 달력과 같은 "수정 완료" 팝업을 띄운다(기존 글자 알림 대체).
  2. Task 73에서 지난달 비교를 없앤 뒤 남은 코드(`getAnalyticsComparisonPeriod`의 지난달·기준일, `sumComparisonTotal`)를 정리한다.
  - 일평균에서 "기타"는 포함(사용자 결정, 코드 변경 없음, 테스트로 고정). API·DB 변경 없음.
- 완료 기준: `npm run verify:isolated` 통과. 표시 금액 변화 없음.
- 결과:
  1. 분석 탭에서 수정하면 "수정 완료 / 소비 내역이 수정되었습니다." 팝업(체크 아이콘, 달력과 같은 문구)을 먼저 띄우고 내역을 다시 불러온다. 수정·삭제 팝업을 상태 하나(`completeAction`)로 합쳤다. 수정·삭제 실패 문구는 예전처럼 글자로 3초 보여 준다.
  2. `getAnalyticsComparisonPeriod`를 일평균 날 수만 돌려주는 `getAnalyticsElapsedDays`로 바꾸고, `sumComparisonTotal`을 없앴다. 일평균 합계는 달력·카테고리 상세와 같은 `sumTransactions`를 쓴다(같은 계산이라 표시 금액은 그대로). 파일 이름 `comparison.ts`는 바꾸지 않았다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0. 도메인 97개(96 → 97, 새 1개: 수정 팝업 먼저·문구·글자 알림 제거, 잔여 코드 없음, 기타 포함·주거 제외 일평균 렌더링 "200,000 VND / 10,400 KRW"). Task 70 테스트는 날 수 함수(윤년 포함)로 바꿨고, Task 72·74 테스트를 새 이름에 맞게 고쳤다. PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 화면은 구조·렌더링 테스트로만 확인했다(헤드리스 렌더링 없음). 수정으로 날짜를 다른 달로 옮기면 팝업이 뜬 채 그 달로 넘어가는 동작은 실제 화면에서 보지 않았다.
- 배포(2026-11-04, 사용자 승인): `6ec1d01`(앱)·`f9768e8`(docs) push. CI Quality run `41780209692` success, Vercel `dpl_KtmpkBD4c5NbbmMo3LMbK6dpo9Et` Ready·production, `f9768e8` 커밋 상태 일치. smoke: `/login` 200, `/` 307, `/api/transactions` 401, `/api/bank-memo-rules` 401, `/manifest.webmanifest` 200, `/sw.js` 200.
- 운영 QA(사용자, 2026-11-05): 통과.

### Task 76: 계좌 출금 알림을 앞부분으로만 해석 (2026-11-04)

- 배경: 운영 알림 `계좌번호 **1234 출금- VND 100,000. 사용 가능한 잔액. VND 1,500,000. SAMPLE USER TRANSFER`가 "해석 불가"로 들어왔다. 끝 문구가 한 단어(참조코드)일 때만 받는 규칙이었다.
- 범위: `lib/bank-notification/parse.ts`, `scripts/domain-smoke-test.cjs`.
  - 계좌 출금은 `계좌번호 **숫자 출금- VND 금액.` 앞부분만 보고 금액을 읽는다. 뒤 문구(잔액·참조코드·이체 설명)는 보지 않고, 메모는 지금처럼 비운다(사용자 결정).
  - 이미 "해석 불가"로 저장된 알림은 바꾸지 않는다. API·DB 변경 없음.
- 완료 기준: `npm run verify:isolated` 통과. 위 운영 원문이 100,000 VND 계좌 출금으로 해석되는 테스트.
- 결과: 계좌 출금 규칙을 `^계좌번호 \*\*\d+ 출금- VND 금액\.(?: |$)`로 바꿨다. 금액 바로 뒤는 마침표여야 해서 `100,0000.`·`100,000.5.`·마침표 없는 문구는 여전히 해석 불가. USD 출금·입금·카드 규칙은 그대로. 계좌번호는 `**1234`로 고정하지 않고 지금처럼 숫자면 받는다.
- 검증: `npm run verify:isolated` exit 0. 도메인 97개(기존 테스트에 사례 추가: 운영 원문 → 100,000 VND·메모 빈칸, 한글·괄호 설명, 뒤 문구 없음 / 해석 불가 3건), build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 이미 "해석 불가"로 저장된 운영 알림(100,000 VND, 2026-11-04)은 고치지 않았다. 배포 전이라 실제 알림으로 확인하지 않았다.
- 배포(2026-11-04, 사용자 승인): `be221fb`(앱)·`6e9b56a`(docs) push(첫 시도는 GitHub 500으로 거부, 재시도 성공). CI Quality run `41810530330` success, Vercel `dpl_CzYVa4VYGAT5ao5ieixLff1rXy1K` Ready·production, `6e9b56a` 커밋 상태 일치. smoke: `/login` 200, `/` 307, `/api/transactions` 401, `/api/bank-memo-rules` 401, `/manifest.webmanifest` 200, `/sw.js` 200.
- 운영 확인(사용자, 2026-11-05): 통과.

### Task 77: 계좌 출금 알림에도 Customize 규칙 적용 (2026-11-05)

- 배경: 사용자 요청. 지금은 카드 결제 알림만 Customize(메모 바꾸기) 규칙을 쓴다.
- 범위: `lib/bank-notification/parse.ts`, `lib/bank-notification/memo-rules.ts`, `app/api/bank-notifications/intake/route.ts`, `scripts/domain-smoke-test.cjs`.
  - 계좌 출금 알림의 금액 뒤 문구(은행이 붙이는 "사용 가능한 잔액. VND 금액." 부분은 뺀다)에 규칙의 포함 문구가 있으면 카드와 같이 규칙의 메모·카테고리로 저장한다.
  - 걸리는 규칙이 없으면 지금처럼 메모는 비우고 카테고리는 없음(Task 76 결정 유지).
  - 규칙 화면·API·DB 변경 없음. 이미 들어온 알림은 바꾸지 않는다.
- 완료 기준: `npm run verify:isolated` 통과. 규칙 일치·불일치·뒤 문구 없음·규칙 조회 실패를 접수 테스트로 확인.
- 결과: 계좌 출금 알림의 금액 뒤 문구로 Customize 규칙을 찾는다. 은행이 붙이는 "사용 가능한 잔액. VND 금액." 부분은 빼서 잔액 숫자에 규칙이 걸리지 않게 했다. 예: `… VND 1,500,000. SAMPLE USER TRANSFER` → "SAMPLE USER TRANSFER"에서 찾는다. 규칙에 걸리면 카드와 같이 규칙의 메모·카테고리로 저장하고, 안 걸리거나 규칙을 못 읽으면 메모 빈칸·카테고리 없음(지금과 같음). 금액 뒤 문구가 없으면 규칙을 읽지 않는다. 카드 결제 동작은 그대로(`applyMemoRules`는 새 `findMemoRule`을 감싼다). 규칙 화면·API·DB는 바꾸지 않았다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0. 도메인 97개(기존 테스트에 사례 추가: 출금 규칙 대상 문구 7건, `findMemoRule` 4건, 접수 시 규칙 일치→"집세"·주거 / 불일치→빈 메모 / 잔액 숫자·안내 문구에 안 걸림 / 규칙 조회 실패→저장 유지 / 뒤 문구 없음→규칙 안 읽음), PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 실제 계좌 출금 알림으로 확인하지 않았다(배포 전). 이미 들어온 알림은 바뀌지 않는다.
- 배포(2026-11-05, 사용자 승인): `90732ba`(앱)·`bfe7f19`(docs) push. CI Quality run `41951179634` success, Vercel `dpl_9Xkjt1jnR9mZbhNsycbMH7JXhgfR` Ready·production, `bfe7f19` 커밋 상태 일치. smoke: `/login` 200, `/` 307, `/api/transactions` 401, `/api/bank-memo-rules` 401, `/manifest.webmanifest` 200, `/sw.js` 200.
- 운영 QA(사용자, 2026-11-06): Task 77 통과. 실제 계좌 출금 알림에서 Customize 규칙 적용을 사용자가 확인.

### Task 78: 분류 대기에서 규칙에 걸린 알림 바로 등록 (2026-11-05)

- 배경: 사용자 요청(전체 탭 개선 제안 1번 채택). 규칙으로 메모·카테고리가 채워진 알림도 지금은 입력 시트를 열고 저장을 눌러야 한다.
- 범위: `lib/bank-notification/quick-register.ts`(새 파일), `components/calendar/use-bank-notification-quick-register.ts`(새 파일), `components/calendar/calendar-view.tsx`, `scripts/domain-smoke-test.cjs`.
  - 금액이 있고 Customize 규칙이 카테고리까지 정한 알림(카드 결제·계좌 출금)에 "등록" 버튼을 둔다. 누르면 시트 없이 그 메모·카테고리·날짜·VND 금액으로 저장한다.
  - 저장 조건은 시트와 같다: 온라인에서만, 최신 환율(1분이 지났으면 다시 받은 뒤), 같은 거래 API·알림 연결(이미 처리된 알림은 409 → 목록에서 뺀다).
  - 카테고리가 없는 알림·해석 불가 알림은 지금처럼 시트로만 등록한다. 줄을 누르면 지금처럼 시트가 열린다. API·DB 변경 없음.
- 완료 기준: `npm run verify:isolated` 통과. 등록 가능 판정·저장 값·오프라인·409·실패를 테스트로 확인.
- 결과: 분류 대기 줄 오른쪽에 "등록" 버튼(44px)을 둔다. 금액이 있고 Customize 규칙이 카테고리까지 정한 카드 결제·계좌 출금 알림에만 보이고, 둘째 줄에 저장될 카테고리를 함께 보여 준다(예: "11월 5일 (수) · 계좌 출금 · 주거"). 누르면 시트 없이 규칙 메모·카테고리·알림 날짜·VND 금액으로 저장하고, 시트 저장과 같이 "저장 완료" 팝업을 띄우고 그 날짜를 선택하고 목록에서 뺀다. 저장 값은 시트의 VND 고정 저장과 같은 함수(`calculateTransactionAmounts`, `convertCurrencyToKrw`)로 만들고 같은 `/api/transactions`·알림 연결을 쓴다. 환율이 1분 넘었으면 다시 받고, 받는 중에는 기다렸다가 새 환율로 저장한다. 오프라인이면 저장하지 않고 시트와 같은 문구를 띄운다. 이미 처리된 알림(409)은 목록에서 빼고, 그 밖의 실패는 오류 문구를 띄운 뒤 다시 누를 수 있다(응답 전에 끊긴 뒤 다시 눌러도 알림 연결 때문에 두 번 저장되지 않는다). 하나를 저장하는 동안 다른 "등록"은 잠기고 당겨서 새로고침도 막는다. 카테고리 없는 알림·해석 불가 알림·줄 누르기는 지금과 같다. API·DB 변경 없음.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0. 도메인 98개(97 → 98, 새 1개: 등록 가능 판정 6건, 저장 값·서버 금액 검사 통과·빈 메모·환율 없음, 오프라인, 환율 갱신 중 대기 후 새 환율 저장·중복 탭 무시·캐시 반영, 409·실패 문구·끊김, 화면 구조). PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 화면은 구조 테스트로만 확인했다(헤드리스 렌더링 없음). 390px 폭에서 긴 금액과 "등록" 버튼이 한 줄에 들어가는지, iPhone에서 버튼 터치는 실기기로 확인하지 않았다. 운영 알림으로 확인하지 않았다(배포 전).
- 화면·실기기 QA(사용자, 2026-11-06): 390px에서 긴 금액과 "등록" 버튼 한 줄 배치, iPhone 버튼 터치 통과. 위 "미실행" 항목은 이 확인으로 해소.
- 운영 QA(사용자, 2026-11-05): Task 78 통과. 실제 알림에서 "등록" 버튼 저장이 정상 반영됨을 사용자가 확인.

### Task 79: 계산 탭 금액 지우기 버튼 (2026-11-05)

- 배경: 사용자 요청(전체 탭 개선 제안 4번 채택). 환율 계산에서 한 칸에 금액을 넣으면 나머지 칸이 잠겨, 다른 통화로 다시 계산하려면 입력한 칸을 손으로 다 지워야 한다.
- 범위: `components/forms/calculator-amount-input.tsx`, `components/forms/exchange-calculator.tsx`, `components/forms/use-exchange-calculator.ts`, `scripts/domain-smoke-test.cjs`.
  - 금액이 들어 있는 입력 칸(잠기지 않은 칸) 오른쪽 안에 × 버튼을 둔다. 누르면 환율 계산 금액(설정 통화·USD·KRW)을 모두 비우고 모든 칸을 다시 입력할 수 있게 한다. 키보드는 그 칸에 남긴다.
  - 잠긴 칸의 더블탭 복사, 환차익 계산 칸, 환율 값은 그대로. 저장 없음, API·DB 변경 없음.
- 완료 기준: `npm run verify:isolated` 통과. 지우기 후 금액·잠금 해제를 훅 테스트로, 버튼 표시 조건을 구조 테스트로 확인.

- 결과: 환율 계산 금액 칸 중 입력 중인 칸(잠기지 않은 칸)에 금액이 있으면 오른쪽 안에 × 버튼(40×44px)이 생긴다. 누르면 설정 통화·USD·KRW 금액을 모두 비우고 모든 칸을 다시 입력할 수 있다. 버튼이 칸의 포커스를 빼앗지 않아 키보드가 닫히지 않고, 지운 뒤 같은 칸에 바로 입력할 수 있다. 버튼이 있을 때는 금액 글자가 버튼 밑으로 들어가지 않게 칸 오른쪽 여백을 넓힌다. 잠긴 칸(더블탭 복사), 환차익 계산 금액, 직접 고친 환율은 그대로 둔다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0. 도메인 99개(98 → 99, 새 1개: USD 10 입력 → 지우기 → 잠금 해제·세 금액 빈칸·환차익 금액과 고친 환율 유지 → KRW 25,300 재입력 시 1,000 PHP, 버튼 표시 조건·포커스 유지·여백·두 통화 쌍 연결 구조). PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 화면은 구조·훅 테스트로만 확인했다(헤드리스 렌더링 없음). iPhone에서 × 를 눌러도 키보드가 닫히지 않는지는 실기기로 확인하지 않았다.

- 운영 QA(사용자, 2026-11-05): Task 79 통과.
- 실기기 확인(사용자, 2026-11-06, iPhone): × 를 누른 뒤 키보드가 유지되는 동작 정상. 위 "미실행" 항목은 이 확인으로 해소.

### Task 80: 전기 탭 지난달 요약 보기 · 계량기 칸에 최근 수치 표시 (2026-11-05)

- 배경: 사용자 요청(전체 탭 개선 제안 8번 채택). 지금은 최근 기록이 있는 달 요약만 볼 수 있고, 계량기 칸에 이전 수치가 보이지 않는다.
- 범위: `components/electric/use-electric-readings.ts`, `components/electric/electric-view.tsx`, `scripts/domain-smoke-test.cjs`.
  1. 요약 제목 양옆에 이전·다음 달 버튼을 둔다. 누르면 그 달 요약과 기록 목록을 이미 있는 `GET /api/electric-readings?month=`로 읽는다. 다음 달은 이번 달(또는 최근 기록 달)까지.
  2. 계량기 칸이 비어 있으면 가장 최근 기록 수치를 흐린 글씨(placeholder)로 보여 준다. 보고 있는 달과 상관없이 전체에서 가장 최근 기록.
  - 저장·수정·삭제하면 그 기록의 달을 보여 주고 최근 기록도 다시 읽는다. 계산·API·DB 변경 없음.
- 완료 기준: `npm run verify:isolated` 통과. 달 이동 조회·최근 수치·저장 후 달 이동을 훅 테스트로 확인.
- 결과:
  1. 전기 요약 제목 양옆에 이전·다음 달 버튼(44px)을 뒀다. 누르면 그 달 요약과 기록 목록을 기존 `GET /api/electric-readings?month=`로 읽는다. 다음 달은 이번 달(최근 기록이 더 뒤면 그 달)까지만 간다. 달을 넘기면 열려 있던 기록 선택·수정은 닫고, 응답 전에는 이전 달 내용이나 "기록 없음" 대신 "불러오는 중입니다."를 보여 준다. 저장·수정·삭제 중에는 달 이동을 막는다.
  2. 계량기 칸이 비어 있으면 전체에서 가장 최근 기록 수치(예: "1,250.5")를 흐린 글씨로 보여 준다. 값으로 채우지는 않는다. 보고 있는 달과 상관없이 최근 달 응답에서 읽는다. 스크린리더는 "최근 기록 날짜 수치"를 읽는다.
  - 저장·수정·삭제하면 그 기록의 달을 보여 주고 최근 기록을 한 번 다시 읽는다(최근 수치·새 달 반영). 달마다 응답을 메모리 캐시(30초, 기존과 같은 규칙)에 둔다. 기기 저장소에는 넣지 않아 로그아웃 삭제 경로는 그대로다. 요금 계산·API·DB는 바꾸지 않았다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0. 도메인 100개(99 → 100, 새 1개: 최근 달로 시작·최근 수치, 지난달 이동 시 그 달만 조회·응답 전 이전 달 숨김·최근 수치 유지, 지난달 수정 후 그 달 표시·최근 기록 재조회, 새 달 첫 기록 후 최근 달 전환, 화면 구조). PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 화면은 구조·훅 테스트로만 확인했다(헤드리스 렌더링 없음). 390px 폭에서 제목·버튼·통화 전환이 한 줄에 들어가는지는 계산으로만 확인했다(약 331px / 358px). 운영 데이터로 지난달 조회를 확인하지 않았다(배포 전).
- 화면 QA(사용자, 2026-11-06): 390px에서 제목·버튼·통화 전환 한 줄 배치 통과. 위 "미실행" 항목은 이 확인으로 해소.

- 운영 QA(사용자, 2026-11-05): Task 80 통과.

### Task 81: Customize 포함 문구 비교에서 띄어쓰기 무시 (2026-11-05)

- 배경: 사용자 보고. 규칙 포함 문구 "King Food"로 만든 규칙이 실제 알림 "KINGFOODMA"에 걸리지 않았다. 지금은 대소문자와 연속 공백만 무시하고 띄어쓰기는 비교한다.
- 범위: `lib/bank-notification/memo-rules.ts`, `scripts/domain-smoke-test.cjs`.
  - 규칙 매칭(`findMemoRule`, 카드·계좌 출금 공통) 때 문구 양쪽의 모든 공백을 지우고 대소문자를 무시한다. 저장되는 포함 문구·메모 값은 그대로(연속 공백만 한 칸으로 줄임).
- 완료 기준: `npm run verify:isolated` 통과. "King Food" 규칙이 "KINGFOODMA"에 걸리고, 기존 매칭 테스트가 그대로 통과.
- 주의: 이미 들어온 알림은 바뀌지 않는다(Task 77과 같음). 공백만 다른 문구도 걸리므로 규칙이 넓어진다.
- 결과: 규칙 매칭 때 문구의 모든 공백을 지우고 대소문자를 무시한다. "King Food" 규칙이 "KINGFOODMA"·"king food ho chi minh"에 걸리고, "KING FDOOD"는 걸리지 않는다. 저장 값은 그대로다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0. 도메인 100개(기존 테스트에 띄어쓰기 무시 검사 3개 추가), route 41, Origin 47, intake 15, build 성공.
- 미실행: 운영에서 실제 "KINGFOODMA" 알림으로 확인하지 않았다(배포 전). 이미 들어온 알림은 바뀌지 않는다.
- 운영 QA(사용자, 2026-11-06): Task 81 통과. 실제 "KINGFOODMA" 알림이 "King Food" 규칙에 걸려 정상 작동함을 사용자가 확인.

### Task 82: AGENTS.md·CLAUDE.md 규칙 정합성 정리 (2026-11-06)

- 배경: 프롬프트 감사(`/claude-api prompt-audit`) 결과. `AGENTS.md`가 D-027 이전 사실(DB 탭, VND/KRW 전용, 고정 4,400 VND 단가, Excel 9개 컬럼)과 지난 승인 기록을 담고 있어 `CLAUDE.md`와 충돌한다. 두 파일 모두 저장소에 없는 인수인계 파일 이름을 적고 있다.
- 범위: `AGENTS.md`, `CLAUDE.md`, `docs/TASKS.md`(이 항목). 앱 코드·DB·설정 변경 없음.
  - `AGENTS.md`: 2026-09-28·2026-09-25 지난 기록 절 삭제(승인 경계 완화 문구, 삭제된 Windows 경로, "이 규칙을 우선한다"), 탭 이름 설정, 다중 통화, 설정 단가, Excel `input_to_krw`, 계산 탭 설정 통화·USD, DB 쓰기 서버 API 전용, 검증 명령을 `verify:isolated` 기준으로, 사전 확인 문서는 작업 관련 문서 + DECISIONS 충돌 시 멈춤.
  - 두 파일: 없는 파일(`docs/NEXT_STEPS.md`, `HANDOFF-CLAUDE-CODE.md`) 언급과 "대체한다" 표현 제거.
- 완료 기준: 두 파일의 탭·통화·단가·검증·승인 규칙이 `CLAUDE.md`·D-027/D-028·코드와 일치. 문서만 수정이므로 `find docs -maxdepth 1 -type f | sort` 확인.
- 결과: `AGENTS.md`에서 2026-09-28·2026-09-25 지난 기록 절(승인 경계를 느슨하게 하는 문구, 삭제된 Windows 경로, "이 규칙을 우선한다")을 지웠다. 탭 이름(설정, 탭 ID `database`), 다중 통화 저장 필드, 계산 탭 설정 통화·USD, ISO 소수 자릿수, 설정 단가 전기요금, Excel `input_to_krw` 컬럼, DB 쓰기 서버 API 전용, 검증 명령(`verify:isolated`, `npm test` 직접 실행 금지)을 현재 상태로 맞췄다. 사전 확인 문서 7개 필수 읽기는 "작업 관련 문서 확인 + DECISIONS 충돌 시 멈춤"으로 바꿨다. 두 파일에서 없는 파일(`docs/NEXT_STEPS.md`, `HANDOFF-CLAUDE-CODE.md`) 언급과 "대체한다" 표현을 지웠다.
- 검증: 문서만 수정. `find docs -maxdepth 1 -type f | sort` 11개 확인. 두 파일에서 `NEXT_STEPS`, `HANDOFF-CLAUDE`, `4400`, `서버 액션`, `DB 탭` 잔여 없음을 grep으로 확인. 탭 ID(`components/tabs/tab-config.ts`), Excel 컬럼(`lib/db-excel/transactions.ts`), 계산 탭 통화(`components/forms/exchange-calculator.tsx`), 헤지 기본값 2500ms(`lib/fx/server-exchange-rate.ts`)를 코드와 대조.
- 미실행: `npm run verify:isolated`(앱 코드 변경 없음). `AGENTS.md`를 `CLAUDE.md` 안내로 줄이는 통합은 다음 작업 후보로 남긴다.

### Task 83: 환율 조회 규칙 문구 정리 — CLAUDE.md §3 · D-023 (2026-11-06)

- 배경: 아키텍처 리뷰에서 문서와 코드가 어긋난 점을 찾았다. CLAUDE.md는 "화면을 열 때마다 최신 조회"라고 하는데, 클라이언트는 60초(`RATE_REFRESH_AFTER_MS`) 이내면 다시 조회하지 않고 저장 직전에도 새로 받지 않는다. D-023은 "15분 캐시 우선"이라고 하는데, 서버(`lib/fx/server-exchange-rate.ts`)는 요청마다 새로 조회한다. 사용자가 "열 때 항상 조회 + 저장 직전 60초 넘었으면 다시 조회"로 확정했다(최신성과 속도를 함께 지키는 기준).
- 범위: `CLAUDE.md` §3, `docs/DECISIONS.md` D-023, `docs/TASKS.md`(이 항목). 앱 코드 변경 없음.
- 완료 기준: 두 문서가 확정 규칙과 같은 내용이다. 남은 문서에 "15분 캐시 우선" 표현이 없다.
- 결과: CLAUDE.md §3을 "입력 화면을 열 때마다 조회, 저장 직전 60초 넘었으면 다시 조회해 그 환율로 저장"으로 고쳤다. D-023을 현재 서버 동작(요청마다 조회, 실패·2500ms 초과 시 폴백·`stale: true`)과 클라이언트 규칙으로 고치고 변경 이력을 남겼다.
- 검증: 문서만 수정. `grep`으로 AGENTS.md·README·docs에 "15분 캐시" 환율 표현이 남지 않음을 확인(D-029 로그인 제한의 15분은 무관).
- 미실행: `npm run verify:isolated`(앱 코드 변경 없음). **새 규칙의 코드 반영은 아직 안 됐다** — 지금 코드는 열 때 60초 이내면 생략하고 저장 직전에는 다시 조회하지 않는다. 아키텍처 계획의 "저장용 환율 hook" 작업에서 반영한다.

### Task 84: 저장용 환율 — 열 때 항상 조회, 저장 직전 60초 넘었으면 다시 조회 (2026-11-06)

- 배경: Task 83에서 확정한 환율 규칙을 코드에 반영한다(아키텍처 리뷰 "저장용 환율" 후보). 지금은 입력 화면을 열어도 60초 이내면 조회하지 않고, 저장할 때는 환율을 받는 중이면 막기만 한다. 시트를 열고 오래 입력하면 오래된 환율로 저장된다. 열 때 받는 동안 저장 버튼이 꺼져 있어 저장도 늦어진다.
- 범위: `lib/client/rate-keeper.ts`(새 파일, React 없는 환율 보관 module), `components/settings/app-settings-provider.tsx`, `components/forms/use-spending-form.ts`, `components/calendar/use-bank-notification-quick-register.ts`, `components/electric/electric-view.tsx`, `scripts/domain-smoke-test.cjs`. API·DB·계산 함수 변경 없음.
  1. 입력 화면(입력 시트, 전기 탭)을 열면 60초와 상관없이 조회한다(첫 조회 중이면 그 결과를 쓴다).
  2. 저장 직전: 조회 중이면 그 결과를 기다리고, 마지막 조회가 60초를 넘었으면 다시 받은 뒤 그 환율로 금액을 계산해 저장한다. 60초 이내면 다시 받지 않는다.
  3. 조회 중에도 저장 버튼을 막지 않는다(누르면 위 2번대로 기다린 뒤 저장).
  4. 환율을 받지 못하면: 입력 시트는 기존 "응답 없음" 처리와 같이 오프라인 보관함으로, 알림 등록·전기 탭은 오류 문구.
  - 앱 복귀(visibility) 시 60초 기준 조회, 계산 탭 새로고침 버튼은 그대로.
- 완료 기준: `npm run verify:isolated` 통과. rate keeper를 가짜 fetch·시계로 동작 테스트(열 때 조회, 60초 이내 재사용, 60초 초과 재조회, 조회 중 공유, 실패, stale 폴백). 입력 시트·알림 등록이 저장 직전 새 환율로 저장하는지 훅 테스트.
- 결과(커밋 `af7bad1`, 운영 배포·smoke 확인 기록은 `e25d355`): `lib/client/rate-keeper.ts`(React 없는 환율 보관: 열 때 조회·60초 기준 재사용·조회 공유·실패 시 null)를 만들고 설정 provider를 연결했다. provider interface는 `refreshRatesIfOld`를 빼고 `refreshRatesOnOpen`·`ratesForSaving`을 더했다. 입력 시트·알림 바로 등록·전기 탭(교체 확인 저장 포함)은 열 때 조회하고, 저장 직전 `ratesForSaving()` 환율로 금액을 계산해 저장한다. 조회 중에도 저장 버튼을 막지 않는다. 입력 시트에서 환율을 못 받으면 기존 "응답 없음"과 같이 오프라인 보관함으로 보낸다.
- 검증: `npm run verify:isolated` exit 0. 도메인 100개(Task 67 source-regex 테스트를 rate keeper 동작 테스트로 교체, Task 68 전기·Task 78 알림 등록 테스트를 새 흐름에 맞춤), route 41.
- 미실행: 운영 배포·실기기 확인 없음. 입력 시트 저장 흐름은 훅 동작 테스트가 아니라 source 확인만(후보 "저장 경로 합치기"에서 동작 테스트로 바꿀 예정). 60초 넘게 입력하면 미리보기 금액과 저장 금액이 조금 다를 수 있다. 저장 완료 팝업은 금액을 보여 주지 않고, 달력 목록은 실제 저장 값(캐시 반영)을 보여 준다(코드로 확인).

### Task 85: 거래 기록 module 1a — 저장 금액 규칙을 한 곳에 모으기 (2026-11-06)

- 배경: 아키텍처 계획 2번(거래 기록 module)의 첫 단계. 거래 저장 금액 6필드(`amountVnd`·`amountKrw`·`inputCurrency`·`inputAmount`·`inputToKrw`·`vndToKrw`)를 만들고 검사하는 코드가 7곳에 흩어져 있다. `isPositiveCurrencyAmount` 3벌, `isPositiveInteger` 2벌, 환율 regex 여러 벌, 레거시 `inputToKrw` 대체값 2벌, insert 컬럼 목록 2벌.
- 범위: `lib/transactions/transaction-record.ts`(새 파일), `scripts/domain-smoke-test.cjs`, `GLOSSARY.md`(새 파일, 용어 "거래 기록"). **기존 호출 코드는 바꾸지 않는다(동작 변화 없음).** 서버 사용은 1b, 클라이언트 사용·캐시 불일치 수정은 1c.
  - 새 module: 금액·환율 형식 검사, 금액 6필드 검사, 저장 금액 계산(`calculateTransactionAmounts` 사용), 레거시 `inputToKrw` 대체값, insert 행 변환, 저장 응답 select 문자열.
- 완료 기준: `npm run verify:isolated` 통과. 새 module 동작 테스트가 지금 route·offline-sync·quick-register의 결과와 같은 값을 내는지 확인.
- 결과(앱 변경은 `feat:` 커밋, 이 기록은 `docs:` 커밋): `lib/transactions/transaction-record.ts`를 만들었다. 기존 호출 코드는 바꾸지 않았다(동작 변화 없음).
  - 내용: 저장 응답 select 문자열(`TRANSACTION_RECORD_SELECT`), 형식 검사(`isPositiveIntegerAmount`·`isPositiveCurrencyAmount`·`isStoredRate`), 금액 4필드 검사(`validateTransactionAmountFields`, POST·PATCH 공통 문구), 환율 2필드 검사(`validateTransactionRateFields`, POST용), 옛 거래 입력 통화 환율 대체값(`resolveStoredInputToKrw`), 저장 금액 6필드 계산(`buildTransactionRecordAmounts`), insert 행 변환(`toTransactionInsertRow`).
  - `GLOSSARY.md`를 새로 만들고 "거래 기록" 용어를 등록했다.
  - 1b·1c로 옮길 때 고를 차이(지금 코드끼리 다름):
    1. `buildTransactionRecordAmounts`는 반올림해 0이 되는 금액이면 null을 준다. 지금 알림 바로 등록·입력 시트는 "0"을 그대로 보내고 서버가 400으로 거부한다.
    2. 정수 금액 검사: 거래 route는 앞자리 0·자릿수 제한 없음(`/^\d+$/`), offline-sync route는 `^[1-9]\d{0,17}$`(DB numeric(18,0)). module은 거래 route 규칙을 따랐다.
    3. 수정 시트의 `isUsableRate`는 공백을 잘라 내고 소수 자릿수 제한이 없다. module의 `isStoredRate`는 둘 다 허용하지 않는다(거래 route와 같음).
- 검증: `npm run verify:isolated` exit 0, lint 경고 0. 도메인 101개(100 → 101, 새 1개: 형식 검사, 금액·환율 필드 문구, 옛 거래 대체값, 저장 금액 계산이 서버 검사를 통과하고 알림 바로 등록·오프라인 동기화 결과와 같은지, insert 행이 지금 두 API 열과 같은지, select 문자열이 POST route와 같은지). PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 새 module을 쓰는 코드가 아직 없어서 운영 동작은 바뀌지 않는다. 운영 배포 후 확인할 동작 변화도 없다.

### Task 86: 거래 기록 module 1b — 서버 route가 module 사용 (2026-11-06)

- 배경: 아키텍처 계획 2번의 두 번째 단계. Task 85에서 만든 `lib/transactions/transaction-record.ts`를 서버 쪽이 쓰게 해서 금액·환율 검사와 insert 열 목록의 복사본을 없앤다.
- 범위: `app/api/transactions/route.ts`, `app/api/transactions/[id]/route.ts`, `app/api/transactions/offline-sync/route.ts`, `lib/transactions/offline-sync.ts`, `lib/transactions/transaction-record.ts`, `scripts/domain-smoke-test.cjs`. 클라이언트(입력 시트·알림 등록·수정 시트)와 캐시 불일치 수정은 1c.
- 사용자 결정(2026-11-06, Task 85의 차이 3개):
  1. 정수 금액 검사는 DB numeric(18,0)에 맞춰 `^[1-9]\d{0,17}$`로 통일한다. 거래 저장·수정 API에서 19자리 이상은 DB 오류(500) 대신 400이 된다. 앞자리 0은 지금도 금액 일치 검사에서 400이고 문구만 "VND/KRW 금액을 확인해 주세요."로 바뀐다.
  2. 반올림해 0원이 되는 금액은 거부한다. 서버는 지금도 400이라 서버 동작은 그대로다.
  3. 환율 형식은 서버 규칙(공백 불허, 소수 8자리)을 유지한다. 서버 동작은 그대로이고, 수정 시트 `isUsableRate`는 1c에서 맞춘다.
- 완료 기준: `npm run verify:isolated` exit 0, lint 경고 0, 기존 route 테스트 통과. 도메인 테스트에서 세 API를 직접 호출해 검사 결과(상태 코드·문구·insert 행)를 module 규칙과 대조한다.
- 결과(앱 변경은 `feat:` 커밋, 이 기록은 별도 `docs:` 커밋으로 나눈다):
  - 거래 저장 API(`transactions/route.ts`): 금액 4필드·환율 2필드 검사를 `validateTransactionAmountFields`·`validateTransactionRateFields`로, insert 열 목록을 `toTransactionInsertRow`로, select 문자열을 `TRANSACTION_RECORD_SELECT`로 바꿨다. 로컬 `isPositiveInteger`·`isPositiveCurrencyAmount`를 지웠다. 검사 순서와 오류 문구는 그대로다.
  - 거래 수정 API(`[id]/route.ts`): 금액 4필드 검사, 옛 거래 입력 통화 환율 대체값(`resolveStoredInputToKrw`), select 문자열을 module로 바꿨다. 로컬 헬퍼 2개를 지웠다.
  - 오프라인 동기화 API·`lib/transactions/offline-sync.ts`: `isPositiveIntegerAmount`·`isPositiveCurrencyAmount`·insert 행을 module 것으로 바꿨다.
  - module `isPositiveIntegerAmount`를 `^[1-9]\d{0,17}$`로 바꿨다(결정 1).
  - 동작 변화: 거래 저장·수정 API에 19자리 이상 VND/KRW 금액이 오면 DB 오류(500) 대신 400 "VND/KRW 금액을 확인해 주세요."를 준다. 앞자리 0 금액은 400 그대로이고 문구만 금액 일치 문구에서 위 문구로 바뀐다. 결정 2·3은 서버 동작이 그대로다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0, `npx tsc --noEmit -p .` exit 0. 도메인 102개(101 → 102, 새 1개 "Task 86": 세 API를 직접 호출해 insert 행·select·옛 VND 거래 대체값이 module과 같은지, 19자리·앞자리 0·0원·공백 환율·소수 9자리 환율이 DB 호출 없이 400인지, 오프라인 동기화 0원 금액이 insert 없이 400인지). Task 85 테스트는 정수 규칙(18자리, 앞자리 0 불허)과 select 복사본 없음 확인으로 고쳤다. PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 운영 배포 후 실제 저장·수정·오프라인 동기화는 하지 않았다(로그인 후 쓰기라 smoke 범위 밖). 클라이언트 쪽 module 사용과 캐시 불일치 수정은 1c.

### Task 87: 거래 기록 module 1c — 클라이언트가 module 사용, 수정 후 캐시·DB 불일치 수정 (2026-11-06)

- 배경: 아키텍처 계획 2번의 마지막 단계. 입력 시트·알림 바로 등록·수정 시트가 저장 금액을 각자 계산하고, 수정 후 캐시가 옛 거래의 입력 통화 환율을 `null`로 넣어 DB와 달랐다(`use-transaction-edit.ts:99`, 서버는 대체값을 저장).
- 범위: `components/transactions/use-transaction-edit.ts`, `components/transactions/transaction-edit-sheet.tsx`, `components/forms/use-spending-form.ts`, `lib/bank-notification/quick-register.ts`, `lib/transactions/transaction-record.ts`(주석·매개변수 타입), `scripts/domain-smoke-test.cjs`.
- 완료 기준: `npm run verify:isolated` exit 0, lint 경고 0. 수정 후 캐시 값이 서버 `resolveStoredInputToKrw`와 같은지 hook을 실행해 확인한다.
- 결과(앱 변경은 `fix:` 커밋, 이 기록은 별도 `docs:` 커밋으로 나눈다):
  - 수정 후 캐시: `inputToKrw`를 `resolveStoredInputToKrw`로 채운다. 옛 VND 거래는 `vnd_to_krw`, 옛 KRW 거래는 `1`, 그 밖의 옛 거래는 `null`로 서버가 DB에 저장하는 값과 같다. 다시 불러오기 전에도 캐시와 DB가 맞는다.
  - 입력 시트·알림 바로 등록: 저장 금액 6필드를 `buildTransactionRecordAmounts`로 만든다. 따로 계산하던 `amountKrw`(`convertCurrencyToKrw`)와 `calculateTransactionAmounts` 결과가 하나로 합쳐졌다(값은 같다).
  - 수정 시트: 로컬 `isUsableRate`(공백 자름, 소수 자릿수 제한 없음)를 module `isStoredRate`로, 옛 거래 대체값을 `resolveStoredInputToKrw`로, 금액 계산을 `buildTransactionRecordAmounts`로 바꿨다(Task 86 결정 3).
  - 동작 변화(Task 86 결정 2): 반올림해 0원이 되는 금액은 서버에 보내지 않는다. 입력 시트는 "입력 금액을 확인해 주세요."를 보이고, 알림 바로 등록은 draft를 만들지 않아 기존 환율 안내 문구를 보이며, 수정 시트는 저장 버튼이 꺼진다. 전에는 서버로 보내 400을 받았다. 저장 가능한 금액의 값은 그대로다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0, `npx tsc --noEmit -p .` exit 0. 도메인 103개(102 → 103, 새 1개 "Task 87": 수정 hook을 실행해 옛 VND·KRW·기타 통화·환율 있는 거래 4경우의 캐시 `inputToKrw`가 `resolveStoredInputToKrw`와 같은지, 알림 바로 등록 0원·잘못된 환율이 draft 없음인지, 입력 시트·수정 시트가 module을 쓰고 복사본이 없는지). 옛 hook으로 돌리면 이 테스트가 `null !== '0.055'`로 실패하는 것을 확인했다. PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 입력 시트·수정 시트 화면 저장 흐름은 동작 테스트가 아니라 source 확인이다(4번 save gateway에서 동작 테스트로 바꿀 예정). 운영에서 실제 저장·수정은 하지 않았다. iPhone 실기기 미검증.

### Task 88: 전기 기록 module — 월 조회·단가 설정 조회·기본 단가를 한 곳에 모으기 (2026-11-06)

- 배경: 아키텍처 계획 3번. 전기 기록 조회·저장 API(`electric-readings/route.ts`)와 수정·삭제 API(`[id]/route.ts`)에 조회 열 문자열, 월 조회(`fetchMonthRows`), 단가 설정 조회가 따로 복사돼 있었다. 기본 단가 `"4400"` 리터럴도 6곳에 있었다.
- 범위: `lib/electric/electric-record-store.ts`(새 파일), `lib/electric/constants.ts`, `lib/electric/calculations.ts`, `app/api/electric-readings/route.ts`, `app/api/electric-readings/[id]/route.ts`, `app/api/settings/route.ts`, `components/electric/electric-view.tsx`, `GLOSSARY.md`, `scripts/domain-smoke-test.cjs`. POST의 환율 2개 혼용(아래 미결정)은 동작이 바뀌므로 이번 범위에서 뺐다.
- 완료 기준: `npm run verify:isolated` exit 0, lint 경고 0, 기존 전기 테스트 통과. 응답·오류 문구·DB 조회 순서가 전과 같음을 테스트로 확인한다.
- 결과(앱 변경은 `chore:` 커밋, 이 기록은 별도 `docs:` 커밋으로 나눈다):
  - 새 module `electric-record-store.ts`: `ELECTRIC_READING_SELECT`, `fetchElectricMonthRows`, `fetchElectricityRateSettings`, `toElectricityRateSettings`(설정 행 → 단가 설정, 행이 없으면 기본 단가), `respondWithElectricMonth`(그 달 기록 → 단가 설정 순서로 읽고 전기 탭 응답을 만든다. 오류 문구는 기존 두 문구 그대로).
  - 전기 API 4개 메서드(GET·POST·PATCH·DELETE)의 응답 끝부분과 두 route의 로컬 조회 함수·조회 열 복사본을 지웠다.
  - 기본 단가는 `DEFAULT_ELECTRICITY_RATE_SETTINGS`(`lib/electric/constants.ts`) 하나만 쓴다. 쓰이지 않게 된 `ELECTRIC_RATE_VND_PER_KWH`는 지웠다. 설정 API도 `toElectricityRateSettings`를 쓴다.
  - 동작 변화 없음. `[id]/route.ts`의 Supabase 미설정 분기(도달할 수 없던 코드)가 없어졌다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0, `npx tsc --noEmit -p .` exit 0. 도메인 104개(103 → 104, 새 1개 "Task 88": 월 응답이 `buildElectricReadingsResponse` 결과와 같은지, 기록 → 설정 조회 순서, 기록 오류·설정 오류 500 문구, 기록 오류 뒤 설정을 읽지 않는지, 삭제 API 실제 호출 응답과 조회 순서, 설정 행이 없을 때 기본 단가, route에 조회 복사본이 없고 `"4400"`이 constants에만 있는지). PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 남긴 문제(Task 89에서 처리): 전기 기록 저장(POST)은 `vnd_to_krw`에 클라이언트가 보낸 환율을 저장하고, 단가 VND 환산(`rate_vnd_per_unit`)에는 서버가 새로 받은 VND 환율을 쓴다(`route.ts` 단가 계산부). 한 기록에 VND 환율이 2개 섞인다. 새 기록의 요금은 `rate_amount_per_unit`·`rate_to_krw`로 계산하므로 금액 영향은 옛 호환 열 `rate_vnd_per_unit`에 한정된다.
- 미실행: 운영에서 실제 전기 저장·수정·삭제는 하지 않았다. iPhone 실기기 미검증.

### Task 89: 전기 기록 저장이 VND 환율 하나만 쓰기 (2026-11-06)

- 배경: Task 88에서 남긴 문제. 전기 기록 저장(POST)은 `vnd_to_krw`에 앱이 보낸 환율을 저장하면서, 단가의 VND 환산(옛 호환 열 `rate_vnd_per_unit`)에는 서버가 새로 받은 VND 환율을 썼다. VND 단가도 KRW를 거쳐 되돌려서, 설정 시점 환율(`rate_to_krw`)과 서버 환율이 다르면 4,400 VND 단가가 다른 값(예: 5,000)으로 저장될 수 있었다.
- 사용자 결정(2026-11-06): 권장안대로 한 기록에 VND 환율 하나만 쓴다.
- 범위: `lib/electric/calculations.ts`(`electricRateVndPerUnit` 추가), `app/api/electric-readings/route.ts`, `scripts/domain-smoke-test.cjs`.
- 완료 기준: `npm run verify:isolated` exit 0, lint 경고 0. 앱 환율과 서버 환율이 다른 저장 요청에서 `rate_vnd_per_unit`이 기록의 환율로만 계산되는지 저장 API를 호출해 확인한다.
- 결과(앱 변경은 `fix:` 커밋, 이 기록은 별도 `docs:` 커밋으로 나눈다):
  - `electricRateVndPerUnit`: VND 단가는 입력값 그대로, 다른 통화 단가는 단가 환율로 KRW를 구한 뒤 그 기록의 `vnd_to_krw`(앱이 저장 직전에 받은 환율, 60초 규칙)로 VND로 바꾼다.
  - 저장 API가 이 함수를 쓴다. 서버 환율 조회는 그대로 남는다(단가 설정에 환율이 없을 때 `rate_to_krw`로 쓰기 때문). `rate_to_krw`·`vnd_to_krw`·`rate_amount_per_unit` 저장값은 바뀌지 않는다.
  - 영향: 새로 저장하는 기록의 `rate_vnd_per_unit`만 바뀐다. 요금 계산은 `rate_amount_per_unit`·`rate_to_krw`가 있으면 그것을 쓰므로 새 기록의 화면 금액은 그대로다. 이미 저장한 기록은 다시 계산하지 않는다(D-014).
- 검증: `npm run verify:isolated` exit 0, lint 경고 0, `npx tsc --noEmit -p .` exit 0. 도메인 105개(104 → 105, 새 1개 "Task 89": VND 단가 그대로, USD 단가 환산, 잘못된 단가 빈 값, 저장 API에서 앱 환율 0.0055·서버 환율 0.005·설정 환율 0.0056일 때 VND 단가 4400·USD 단가가 기록 환율로만 환산되는지). 옛 계산으로 돌리면 이 테스트가 `'5000' !== '4400'`으로 실패하는 것을 확인했다. PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 운영에서 실제 전기 저장은 하지 않았다. 운영 DB에 이미 섞인 값으로 저장된 기록이 있는지는 조회하지 않았다(재계산하지 않으므로 고치지 않는다).

### Task 90: 화면 저장 경로를 하나의 client module로 모으기 (2026-11-06)

- 배경: 아키텍처 계획 4번. 입력 시트(`components/forms/use-spending-form.ts`), 알림 바로 등록(`components/calendar/use-bank-notification-quick-register.ts`), 거래 수정·삭제(`components/transactions/use-transaction-edit.ts`)가 거래 API 호출, 오류 응답 해석, 이미 처리된 알림(409 `BANK_NOTIFICATION_NOT_PENDING`) 처리, 저장 후 캐시 반영을 각자 반복한다. 오프라인 보관함으로 보낼지 정하는 판단(`responseReceived`)이 입력 시트 안에 숨어 있고, 이 흐름에는 hook을 실행하는 동작 테스트가 일부(바로 등록·수정 캐시)만 있다.
- 범위: 새 client module(`lib/client/transaction-save-gateway.ts`), 위 hook 3개, `scripts/domain-smoke-test.cjs`. 서버 API·DB·의존성은 바꾸지 않는다.
- 완료 기준: `npm run verify:isolated` exit 0, lint 경고 0. 세 흐름을 hook 실행 동작 테스트로 확인한다(성공·409·네트워크 실패→보관함·서버 오류). 동작이 바뀌는 항목은 사용자 결정을 받아 기록한다.
- 사용자 결정(2026-11-06, 권장안 채택):
  1. 저장·수정 요청이 2xx인데 응답 본문을 읽지 못하면 세 화면 모두 저장된 것으로 본다. 이전에는 입력 시트·수정 시트가 실패로 표시했고, 입력 시트는 다시 누르면 새 ID로 같은 거래가 한 번 더 저장될 수 있었다(알림 바로 등록은 이미 성공 처리).
  2. 응답을 받지 못했거나 오류 응답 본문을 읽지 못하면 한국어 기본 문구("저장에 실패했습니다." / "수정에 실패했습니다." / "삭제에 실패했습니다.")를 보여준다. 이전에는 알림으로 연 입력 시트·수정·삭제에서 브라우저 영어 오류("Load failed", "Unexpected token …")가 그대로 나왔다. 서버가 보낸 오류 문구는 이전처럼 그대로 보여준다.
- 결과(앱 변경은 `fix:` 커밋, 이 기록은 별도 `docs:` 커밋으로 나눈다):
  - 새 `lib/client/transaction-save-gateway.ts`: `saveNewTransaction(draft)`, `saveTransactionEdit(transaction, edit)`, `deleteTransaction(transaction)`. API 호출, 응답 해석, 409 판별, 캐시 반영을 맡고 결과를 `ok` / `notificationUnavailable` / `rejected` / `noResponse` 네 종류로 돌려준다.
  - 입력 시트: `responseReceived` 변수를 없앴다. 결과가 `noResponse`이거나 저장 직전 환율을 받지 못했을 때만 오프라인 보관함으로 보낸다(같은 `clientTransactionId`라 서버가 이미 저장했어도 동기화에서 중복되지 않는다). 알림 모드에서는 이전처럼 보관함에 넣지 않는다.
  - 알림 바로 등록·수정·삭제 hook에서 fetch·응답 파싱·캐시 복사 코드가 빠졌다. 화면 문구와 목록 처리 흐름은 위 결정 외에는 그대로다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0, `npx tsc --noEmit -p .` exit 0. 도메인 106개(105 → 106, 새 1개 "Task 90": 입력 시트 성공·2xx 본문 없음·응답 없음→보관함·환율 없음→보관함·보관함 불가 문구·서버 오류 2가지·알림 409·알림 응답 없음, 바로 등록 2xx 본문 없음, 수정 실패 3가지·2xx 본문 없음·월 변경 캐시 비우기, 삭제 4가지, 세 hook에 fetch·캐시 복사본이 없는지). 기존 바로 등록·수정 harness는 gateway를 같은 가짜 fetch·캐시로 불러오게 바꿨다. 세 hook을 이전 코드로 돌리고 같은 가짜 fetch·캐시를 주면 이 테스트가 "2xx 본문 없음" 단계에서 실패하는 것을 확인했다. PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 운영에서 실제 저장·수정·삭제·오프라인 보관은 하지 않았다. iPhone Safari·설치형 PWA 실기기 미검증.

### Task 91: 표시 금액 계산을 하나의 module로 모으기 (2026-11-06)

- 배경: 아키텍처 계획 5번. 표시 금액을 소수 4자리 정수(BigInt)로 바꾸는 `parseAmountScaled`와 되돌리는 문자열 변환이 `lib/transactions/display-amount.ts`, `lib/calendar/transactions.ts`(2벌), `lib/analytics/summary.ts`, `lib/analytics/comparison.ts`에 같은 코드로 복사돼 있다. 한 곳만 고치면 달력·분석 합계가 서로 어긋날 수 있다.
- 범위: `lib/transactions/display-amount.ts`에 공용 함수를 두고 나머지 세 파일이 쓰게 한다. `scripts/domain-smoke-test.cjs`. 화면·서버 API·DB·의존성은 바꾸지 않는다. 다른 파일이 쓰는 export 이름은 그대로 둔다.
- 완료 기준: `npm run verify:isolated` exit 0, lint 경고 0. 표시 금액 결과가 바뀌지 않는다(기존 테스트 그대로 통과). 소수·잘못된 값·자릿수 경계를 공용 함수 테스트로 확인하고, 세 파일에 복사본이 없는지 확인한다.
- 결과(앱 변경은 `refactor`성 정리라 `chore:` 커밋, 이 기록은 별도 `docs:` 커밋으로 나눈다):
  - `lib/transactions/display-amount.ts`에 `DISPLAY_AMOUNT_SCALE`, `parseDisplayAmountScaled`, `formatDisplayAmountScaled`, `compareDisplayAmounts`를 두고 `sumDisplayCurrencyAmounts`도 이 함수로 계산한다.
  - `lib/calendar/transactions.ts`(`parseAmountScaled`·`sumAmountStrings`·`sumColorBasisAmounts` 안의 복사본), `lib/analytics/summary.ts`(`parseAmountScaled`·`formatAmountScaled`·`compareIntegerStrings`), `lib/analytics/comparison.ts`(`parseAmountScaled`, 일평균 문자열 변환)의 복사본을 지웠다. 다른 파일이 쓰는 export 이름(`sumTransactions`, `sumColorBasisAmounts`, `getTransactionAmount`, `sumCurrencyAmounts`, `getDailyAverage` 등)은 그대로다.
  - 동작 변화 없음. 화면·서버 API·DB·의존성 변경 없음.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0, `npx tsc --noEmit -p .` exit 0. 도메인 107개(106 → 107, 새 1개 "Task 91": 공용 함수의 변환·되돌리기, 합계에서 빠지는 값 8가지, 0.1+0.2=0.3, 비교, 같은 거래의 달력 합계 = 분석 분류별 합의 합, 주거 제외 색 기준, USD·CLF 일평균, 세 파일에 복사본이 없는지). 일회성 확인(커밋하지 않음): HEAD 코드와 새 코드를 무작위 거래 3,000묶음(통화 6개, 잘못된 금액 포함)으로 7개 함수(`sumTransactions`, `sumColorBasisAmounts`, `buildDailyColorAverageBasis`, `summarizeByCategory`, `sumCurrencyAmounts`, `getDailyAverage`, `getDailyAmountTone`)에 넣어 21,000번 비교해 모두 같았다. PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 운영 화면에서 달력·분석 금액을 직접 보지는 않았다(표시 결과가 같다는 것은 위 비교로 확인). iPhone Safari·설치형 PWA 실기기 미검증.
- 남긴 것(이번 범위 밖, 바꾸지 않음): `formatCalendarAmount`는 소수가 있는 금액의 짧은 표시(예: `1.2k`)를 `Number`로 계산한다. 표시용 반올림이라 저장 금액에는 영향이 없다. `lib/fx/money.ts`의 USD 센트 계산(`USD_AMOUNT_SCALE`)은 단위가 달라 합치지 않았다.

### Task 92: 전기 화면 저장을 controller hook으로 분리 (2026-11-06)

- 배경: 아키텍처 계획 6번(큰 화면 controller 분리). 크기 비교: `electric-view.tsx` 833줄·상태 20개·서버 쓰기 4곳(단가 저장, 기록 저장, 수정, 삭제), `database-view.tsx` 700줄·서버 요청 4곳(Excel 다운로드·미리보기·반영, 검색), `calendar-view.tsx` 809줄·서버 요청 0곳(이미 hook으로 나뉨). 전기 화면의 쓰기 4곳은 응답 본문을 확인 없이 읽어, 연결이 끊기거나 오류 페이지가 오면 브라우저 영어 오류가 보이고 저장 성공 응답을 못 읽으면 실패로 표시한다(Task 90 이전의 거래 저장과 같은 문제).
- 사용자 결정(2026-11-06, 권장안 채택): 전기 화면 먼저 하고 설정 탭(`database-view.tsx`)은 다음 task로 한다. 달력 화면은 분리하지 않는다. 전기 화면에도 Task 90의 응답 규칙(한국어 기본 문구, 2xx면 저장된 것으로 보고 본문이 없으면 전기 기록을 다시 불러온다)을 적용한다.
- 범위: 새 `lib/client/api-request.ts`(요청·응답 읽기 공용), 새 `lib/client/electric-save-gateway.ts`, 새 `components/electric/use-electric-mutations.ts`, `components/electric/electric-view.tsx`, `lib/client/transaction-save-gateway.ts`(공용 요청 함수 사용), `scripts/domain-smoke-test.cjs`. 서버 API·DB·의존성·화면 모양은 바꾸지 않는다.
- 완료 기준: `npm run verify:isolated` exit 0, lint 경고 0. 전기 저장·교체 확인·수정·삭제·단가 저장을 hook 실행 동작 테스트로 확인한다(성공, 409 두 종류, 응답 없음, 서버 오류, 2xx 본문 없음, 저장 직전 환율). Task 90 테스트는 그대로 통과한다.
- 결과(앱 변경은 `fix:` 커밋, 이 기록은 별도 `docs:` 커밋으로 나눈다):
  - 새 `lib/client/api-request.ts`: `requestApi`(응답 없음은 예외 대신 `noResponse`, 본문을 못 읽으면 빈 객체), `jsonRequest`, `apiErrorMessage`. `lib/client/transaction-save-gateway.ts`도 이 함수를 쓰도록 바꿨다(동작 그대로, Task 90 테스트 그대로 통과).
  - 새 `lib/client/electric-save-gateway.ts`: `saveElectricityRate`, `saveElectricReading`(같은 날 기록이 있으면 `readingExists`, 교체 시 `replaceExisting`), `updateElectricReading`(날짜 중복은 `dateExists`), `deleteElectricReading`.
  - 새 `components/electric/use-electric-mutations.ts`(controller hook): 저장 중 상태(`saving`·`rateSaving`·`mutatingId`), 결과 문구, 교체 확인, 수정 팝업, 완료 팝업, 두 번 탭 막기, 저장 직전 환율(`ratesForSaving`)을 맡는다. 화면은 입력값·선택만 갖고 콜백으로 입력칸을 비운다.
  - `electric-view.tsx` 833줄 → 650줄. 화면 모양·문구·버튼 비활성 조건은 그대로다.
  - 바뀐 동작(사용자 결정): 응답 없음·읽을 수 없는 오류는 한국어 기본 문구("저장에 실패했습니다." / "수정에 실패했습니다." / "삭제에 실패했습니다." / "전기 단가를 저장하지 못했습니다."). 2xx인데 본문을 못 읽으면 저장된 것으로 보고 전기 기록을 다시 불러온다. 저장 뒤 다시 불러오기가 실패해도 저장 실패로 바꾸지 않는다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0, `npx tsc --noEmit -p .` exit 0. 도메인 108개(107 → 108, 새 1개 "Task 92": 저장 성공·2xx 본문 없음→다시 불러오기·환율 없음, 같은 날 409→교체 확인→교체 저장, 교체 중 또 바뀜, 저장 중 취소 무시·두 번 저장 무시, 저장 실패 3가지, 수정 빈 값 2가지·날짜 중복·서버 오류·연결 실패·읽을 수 없는 오류가 모두 수정 팝업으로 가는지, 수정 성공, 삭제 4가지, 단가 저장 성공·실패 3가지, 화면에 fetch·응답 해석이 없는지). 기존 문자열 검사 4곳(날짜 중복 팝업, 수정 오류 팝업, 저장 직전 환율, 삭제 완료 팝업)을 이 동작 테스트로 옮겼다. 공용 요청 함수를 이전 규칙(본문을 못 읽으면 예외)으로 잠시 바꾸면 Task 92 테스트가 "2xx 본문 없음" 단계에서 실패하는 것을 확인하고 되돌렸다. PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 운영에서 실제 전기 저장·교체·수정·삭제·단가 저장은 하지 않았다. iPhone Safari·설치형 PWA 실기기 미검증.
- 남긴 것: 설정 탭(`database-view.tsx`)의 Excel 다운로드·미리보기·반영·검색은 Task 93으로 한다(사용자 결정). 전기 조회 hook(`use-electric-readings.ts`)도 오류 응답 본문을 확인 없이 읽는다(읽기 전용이라 이번 범위 밖, 바꾸지 않음).

### Task 93: 설정 탭 Excel·검색을 controller hook으로 분리 (2026-11-06)

- 배경: 아키텍처 계획 6번의 남은 화면(Task 92에서 사용자가 "설정 탭은 다음 task"로 정함). `database-view.tsx` 700줄 안에 Excel 다운로드·미리보기·반영, 메모 검색 요청 4곳이 그대로 있다. 오류 응답 본문을 확인 없이 읽어 연결이 끊기거나 오류 페이지가 오면 브라우저 영어 오류가 보이고, Excel 반영이 성공했는데 응답을 못 읽으면 실패로 표시하고 달력·분석 캐시도 비우지 않는다.
- 사용자 결정(2026-11-06, 권장안 채택):
  1. Excel 반영이 2xx인데 응답 본문을 못 읽으면 반영 완료로 처리한다(캐시 비우기, 달력 동기화 알림, 검색 갱신). 건수를 모르므로 "반영했습니다."만 보여준다.
  2. Excel 반영 요청 뒤 응답을 못 받으면(반영 여부를 모름) 달력·분석 캐시를 비우고 "Excel 반영 결과를 확인하지 못했습니다. 달력에서 반영 여부를 확인해 주세요."를 보여준다. 미리보기는 남겨 다시 누를 수 있다. 서버가 미리보기 때의 기존 건수를 확인하므로(`p_expected_existing_count`) 다시 반영해도 두 번 들어가지 않는다.
  3. 그 밖의 연결 실패·읽을 수 없는 오류는 Task 90·92와 같이 한국어 기본 문구를 쓴다.
- 범위: 새 `lib/client/db-excel-gateway.ts`, 새 `components/database/use-transactions-excel.ts`, 새 `components/database/use-transaction-search.ts`, `components/database/database-view.tsx`, `lib/client/api-request.ts`(본문 읽기 함수 공개), `scripts/domain-smoke-test.cjs`. 서버 API·DB·의존성·화면 모양은 바꾸지 않는다.
- 완료 기준: `npm run verify:isolated` exit 0, lint 경고 0. Excel 다운로드·미리보기·반영과 검색을 hook 실행 동작 테스트로 확인한다(성공, 서버 오류, 응답 없음, 2xx 본문 없음, 반영 뒤 검색 갱신, 늦게 도착한 검색 응답 무시). 운영에서 실제 Excel 반영은 하지 않는다.
- 결과(앱 변경은 `fix:` 커밋, 이 기록은 별도 `docs:` 커밋으로 나눈다):
  - 새 `lib/client/db-excel-gateway.ts`: `downloadTransactionsExcel`, `previewTransactionsExcel`(2xx라도 본문을 못 읽으면 실패, 저장하지 않으므로), `commitTransactionsExcel`(`ok` 건수 또는 null / `unknown` / `rejected`), `searchTransactionsByMemo`. `lib/client/api-request.ts`의 본문 읽기 함수를 `readApiPayload`로 공개했다(다운로드 오류 응답용).
  - 새 `components/database/use-transactions-excel.ts`: 기간·파일·미리보기·반영 확인, 세 요청의 진행 상태·결과 문구, 통화 변경 시 미리보기 비우기, 반영 뒤 캐시 비우기·달력 동기화 알림.
  - 새 `components/database/use-transaction-search.ts`: 검색어·결과·진행 상태, 늦게 도착한 응답 무시(요청 번호), 통화 변경 시 결과 비우기, Excel 반영 뒤 검색 갱신(`refreshAfterImport`).
  - `database-view.tsx` 700줄 → 396줄. 화면 모양·문구·버튼 조건은 그대로다. 수정 시트(`useTransactionEdit`) 연결도 그대로다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0, `npx tsc --noEmit -p .` exit 0. 도메인 109개(108 → 109, 새 1개 "Task 93": 미리보기 성공·실패 3가지, 반영 성공(토큰·캐시·달력 알림·검색 갱신)·2xx 본문 없음·응답 없음(캐시 비우기·미리보기 유지)·거절 2가지, 파일 없음·2MB 초과, 통화 변경, 다운로드 성공·실패 3가지·기간 오류, 검색 성공·빈 검색어·실패 3가지·Supabase 미설정·늦은 응답 무시·반영 뒤 갱신 성공/실패·검색 전 갱신 없음·통화 변경, 화면에 fetch·캐시 처리가 없는지). 기존 문자열 검사(통화 변경 초기화, 검색 memo 파라미터·요청 번호·빈 검색어)를 이 동작 테스트로 옮기고, `clearSearch` 검사는 검색 hook 파일을 읽게 바꿨다. 일회성 확인: 반영 "응답 없음"을 일반 실패로, "2xx 본문 없음"을 실패로 각각 바꾸면 이 테스트가 실패하는 것을 확인하고 되돌렸다. PWA 문법, build, 인증 설정, Origin 47개, intake 15개, route 41개.
- 미실행: 운영에서 실제 Excel 다운로드·미리보기·반영·검색은 하지 않았다(반영은 운영 데이터를 교체한다). iPhone Safari·설치형 PWA 실기기 미검증.
- 남긴 것: 아키텍처 계획 0~6번 완료. 조회 전용 hook(`use-electric-readings.ts` 등)의 오류 응답 읽기는 바꾸지 않았다(Task 92에 기록).

### Task 94: 세션 토큰 사용량 줄이기 — TASKS 보관본 분리·읽기 규칙 (2026-11-08)

- 배경: 11/2~11/8 세션 38개 실측 총 약 195M 토큰, 96%가 대화 재읽기(cache read). 상위 5개 세션이 41%(최대 25.3M: 한 세션에서 Task 4개 연속, 대화 37k→296k). 도구 출력 중 코드 통째 읽기 48%, `TASKS.md`(275KB) 17%, `domain-smoke-test.cjs` 15%.
- 범위: `docs/TASKS.md`(Task 1~83을 분리), 새 `docs/TASKS_ARCHIVE.md`, `CLAUDE.md` §0·§6-1, 로컬 `~/.claude/skills/handover/SKILL.md`(분량 제한, 저장소 밖). 앱 코드·DB·설정 변경 없음.
- 완료 기준: 원본 줄이 두 파일에 빠짐·중복 없이 나뉜다. `TASKS.md`가 40KB 이하이다. CLAUDE.md에 1 Task = 1 세션, 큰 파일 부분 읽기 규칙이 있다.
- 결과: `TASKS.md` 275KB → 36KB(Task 84~93), `TASKS_ARCHIVE.md` 240KB(Task 1~83, 내용 변경 없음). CLAUDE.md §6-1 추가. handover 스킬에 4KB·120줄 이하, 완료 내역은 TASKS 참조로 대체 규칙 추가.
- 원본 대조: 원본과 비교해 보관본 본문·최근 본문이 줄 단위로 같음을 확인(`### Task` 제목 93 + 10 = 103, 원본과 같음).
- 검증: `npm run verify:isolated` exit 0(앱 코드 변경 없음, 문서 변경의 회귀 확인용). 도메인 109, 인증 설정 통과, Origin 47, intake 15, route 41.
- 미실행: 효과(세션당 토큰 감소)는 다음 세션들에서 확인해야 한다.

### Task 95: 운영 설정 조회 응답 시간 측정과 Task 66 읽기 확인 (2026-11-08)

- 배경: 인수인계서 §5 1~2번. 읽기 전용 확인만 한다. 코드·DB·설정은 바꾸지 않는다.
- 범위: 운영 로그인 후 브라우저 개발자 도구 Network 탭으로 `/api/settings` 응답 시간을 화면별로 기록하고, 같은 세션에서 `/api/transactions` 읽기가 되는지 확인한다.
- 완료 기준: 화면별 응답 시간과 읽기 확인 결과가 기록된다. 측정하지 못한 항목은 그대로 적는다.
- 결과:
  - 측정(운영, 로그인 세션, 화면별 1회 값): 달력 200 1.26초, 분석 200 412ms, 설정 200 589ms.
  - 인증 없이 GET 한 `/api/settings`는 401, 0.11~0.41초(5회)였다. DB를 읽기 전 종료되므로 위 측정값과 비교하지 않는다.
  - Task 66 읽기 확인: 로그인 후 달력의 거래 목록이 정상으로 나왔다(`/api/transactions` 성공).
- 미실행: `/api/settings` 호출 건수 전체(화면 이동 중 중복 호출 여부)는 세지 않았다. 측정은 화면당 1회 값이라 표본이 작다. 쓰기 확인(Task 66 쓰기)은 승인 전이라 하지 않았다. iPhone Safari·설치형 PWA는 실기기 미검증.
- 남긴 것: 호출 건수 확인이 필요하면 같은 Network 탭에서 설정 화면 진입·복귀를 여러 번 반복해 건수를 센다.

### Task 96: 조회 hook 오류 응답 읽기 통일 (2026-11-08)

- 배경: 인수인계서 §5 3번. 조회 hook이 응답 본문을 확인 없이 `response.json()`으로 읽는다(`use-monthly-transactions.ts`, `use-electric-readings.ts`, `use-bank-notifications.ts`, `bank-memo-rules-section.tsx` 목록 조회, `app-settings-provider.tsx` 설정 조회·통화 변경). 오류 페이지(HTML)나 연결 끊김이면 "Unexpected token"·"Failed to fetch" 같은 브라우저 영어 오류가 화면에 보일 수 있고, 2xx인데 본문이 비면 전기 화면은 오류 없이 빈 상태로 끝난다.
- 범위: 위 5개 파일, `lib/client/api-request.ts`(필요 시 주석만), `scripts/domain-smoke-test.cjs`. 서버 API·DB·의존성·화면 모양은 바꾸지 않는다.
- 규칙(Task 90·92·93과 같게): 본문은 `readApiPayload`로 읽고 서버 문구가 있으면 그것을, 없으면 한국어 기본 문구를 쓴다. 응답이 없으면 한국어 기본 문구. 조회는 2xx라도 필요한 값이 없으면 실패로 본다. 통화 변경(PATCH)은 쓰기이므로 2xx면 저장으로 보고, 본문이 없으면 요청한 통화를 쓴다.
- 완료 기준: `npm run verify:isolated` exit 0, lint 경고 0. hook 실행 동작 테스트로 서버 오류(HTML 본문), 응답 없음, 2xx 본문 없음을 확인한다.
- 결과(앱 변경은 `fix:` 커밋, 이 기록은 별도 `docs:` 커밋으로 나눈다):
  - 5개 파일의 조회가 `requestApi`(응답 없음 → `noResponse`, 본문은 `readApiPayload`)와 `apiErrorMessage`를 쓴다. `api-request.ts`는 바꾸지 않았다.
  - 2xx라도 필요한 값이 없으면 실패: 월 거래(`transactions` 배열), 전기(`readings` 배열), 분류 대기 알림(`notifications` 배열, 실패 시 보이던 목록 유지), 메모 규칙(`rules` 배열), 설정(`vndToKrw` 문자열, KRW만 남은 환율로 계산하지 않게).
  - 통화 변경(PATCH): 2xx면 저장으로 보고 본문에 통화가 없으면 요청한 통화를 쓴다. 실패·응답 없음은 한국어 문구.
  - 화면 모양·문구·서버 API는 그대로. 알림 무시·메모 규칙 추가/수정/삭제(쓰기)는 바꾸지 않았다.
- 검증: `npm run verify:isolated` exit 0, lint 경고 0. 도메인 110개(109 → 110, 새 1개 "Task 96": 위 5곳 각각 HTML 오류 본문·서버 문구·응답 없음·2xx 본문 없음, 알림 401·목록 유지, 메모 규칙 성공, 통화 변경 5가지, 조회 hook에 확인 없는 `.json()` 없음). 기존 문자열 검사 3곳(`fetch(` → `requestApi(`)을 고쳤고, 월 조회·전기 hook 테스트 harness가 `api-request`를 같은 vm context에서 불러오게 했다(실제 네트워크로 나가지 않게). 일회성 확인: 전기 hook의 2xx 본문 검사를 빼면 이 테스트가 실패하는 것을 확인하고 되돌렸다. PWA 문법, build, 인증 설정, Origin 47, intake 15, route 41.
- 미실행: 운영에서 오류 응답을 일부러 만들어 보는 확인은 하지 않았다. iPhone Safari·설치형 PWA 실기기 미검증.

### Task 97: 메모칸 지우기(x) 버튼 (2026-11-16)

- 배경: 사용자 요청. 소비 입력·수정의 메모칸에 글자가 있으면 x 버튼으로 한 번에 지운다.
- 범위: `components/ui/memo-field.tsx`(입력·수정 시트가 함께 쓰는 메모칸), `scripts/domain-smoke-test.cjs`. 서버 API·DB·의존성은 바꾸지 않는다.
- 완료 기준: 메모가 있을 때만 x 버튼이 보이고, 누르면 메모가 비워지며 저장되지는 않는다(저장 버튼을 눌러야 반영). `npm run verify:isolated` exit 0.
- 결과: 메모칸 오른쪽 위에 x 버튼(44px, `aria-label="메모 지우기"`)을 넣었다. 메모가 있을 때만 보이고, 누르면 메모를 비우고 메모칸에 포커스를 둔다. 저장·삭제 중에는 눌리지 않는다. 글자가 버튼 밑으로 들어가지 않게 메모칸 오른쪽 여백을 늘렸다. 버튼이 들어가면서 바깥 `<label>`을 `<div>` + `label htmlFor`로 바꿨다(라벨 연결은 유지). 입력 시트·수정 시트 둘 다 같은 컴포넌트라 함께 적용된다.
- 검증: `npm run verify:isolated` exit 0. 도메인 111개(110 → 111, 새 1개 "Task 97": 빈 메모면 버튼 없음, 누르면 빈 값·포커스, 저장 중 비활성, 44px, 오른쪽 여백, 라벨 연결). build, 인증 설정, Origin 47, intake 15, route 41.
- 미실행: 실제 브라우저 화면 확인은 하지 않았다(자동 테스트는 컴포넌트 구조·동작만 본다). iPhone Safari·설치형 PWA 실기기 미검증. 커밋·push는 승인 전.

### Task 98: 달력 월 조회 1000행 방어 (2026-11-16)

- 배경: 프로젝트 검토에서 나온 개선 1번. 달력 월 조회(`app/api/transactions/calendar/route.ts`)만 한 번에 읽어서, 한 달 거래가 1000건을 넘으면 오류 없이 잘려 합계가 틀릴 수 있었다.
- 범위: 달력 route, `lib/transactions/transaction-lookup.ts`(새 파일), 테스트. 응답 모양·화면·DB는 바꾸지 않는다.
- 완료 기준: 1000건이 넘는 달도 전부 읽고, 확인이 안 되면 일부 데이터 대신 오류를 낸다. `npm run verify:isolated` exit 0.
- 결과: 달력이 분석과 같은 검증된 페이지 읽기(`readTransactionLookupRows`)를 쓴다. 건수가 페이지 사이에 바뀌거나, 페이지가 빠지거나, ID가 중복·누락이면 500 "달력 데이터를 불러오지 못했습니다."로 응답한다. 정렬은 `spent_date` → `created_at` → `id`. 월 범위 조건은 그대로다.
- 검증: 새 테스트 2개("Task 98": 1000건 초과 달 전체 반환, 확인 실패 시 오류). 전체 검증은 Task 102 아래 "공통 검증" 참고.
- 미실행: 실제 Supabase에서 1000건 초과 데이터로 확인하지 않았다(가짜 DB 테스트만).

### Task 99: 거래 조회 코드 중복 제거 (2026-11-16)

- 배경: 개선 2번. 같은 조회 컬럼 목록과 행 변환 함수(`mapTransactionRow`)가 달력·분석·검색 route에 복사돼 있었다.
- 범위: `lib/transactions/transaction-lookup.ts`, 달력·분석·검색 route, 테스트.
- 완료 기준: 세 route가 한 module의 컬럼 목록·변환·페이지 읽기를 쓰고 응답은 그대로다.
- 결과: `TRANSACTION_LOOKUP_SELECT`, `TransactionLookupRow`, `toCalendarTransaction`, `readTransactionLookupRows`를 한 파일에 모았다. 변환 결과는 이전과 같다(테스트가 JSON 출력 일치를 확인). 분석의 서버 로그용 영어 오류 문구만 "Analytics row count…" → "Transaction row count…"로 바뀌었다(사용자 문구는 그대로).
- 남긴 것(일부러 합치지 않음): Excel 다운로드(`export/route.ts`)는 컬럼(`exchange_rate_status` 추가)과 페이지 읽기 방식이 달라 그대로 뒀다. 저장·수정 응답용 `TRANSACTION_RECORD_SELECT`도 컬럼이 더 많아 그대로다.
- 검증: 새 테스트 1개("Task 99").

### Task 100: 메모 검색 `*` 사용 시 결과 누락 수정 (2026-11-16)

- 배경: 개선 3번. `*`가 들어간 검색어는 DB에서 50건으로 자른 뒤 다시 걸러서, 실제 일치 건이 더 있어도 50건보다 적게 나올 수 있었다.
- 범위: `app/api/transactions/search/route.ts`, 테스트.
- 완료 기준: `*` 검색도 실제 일치 건을 최신순으로 최대 50건 돌려준다. `*` 없는 검색은 지금처럼 1회 조회다.
- 결과: `*` 검색은 200행씩 읽으며 실제 일치 50건이 차거나 행이 끝날 때까지 다음 페이지를 읽는다. 상한은 10페이지(2,000행)이고, 상한에 닿으면 찾은 만큼 돌려준다. `*` 없는 검색은 50건 제한 1회 조회 그대로다. 두 경우 모두 마지막 정렬 키로 `id`(내림차순)를 추가해 같은 날짜·시각 거래의 순서를 고정했다(요청 밖 변경, 결과 건수는 같다).
- 검증: 새 테스트 2개("Task 100").
- 미실행: 실제 Supabase 확인 없음. `*` 검색에서 DB 후보가 2,000행을 넘으면 그 뒤의 일치 건은 나오지 않는다(수용한 상한).

### Task 101: 의존성 패치 업데이트 (2026-11-16)

- 배경: 개선 4번. 사용자 승인(2026-11-16 요청)으로 진행. 보안 문제는 아니다.
- 범위: `package.json`, `package-lock.json`만.
- 결과: `next` 16.4.5 → 16.4.6, `eslint-config-next` 16.4.5 → 16.4.6, `@supabase/supabase-js` 2.118.0 → 2.119.0, `lucide-react` 1.14.0 → 1.73.0, `tailwindcss`·`@tailwindcss/postcss` 4.3.0 → 4.3.5, `@types/react` 19.2.14 → 19.3.0, `@types/react-dom` 19.2.3 → 19.3.0, `@types/node` 20.19.40 → 20.19.43, `eslint` 9.39.4 → 9.39.5. `overrides`는 그대로다.
- 올리지 않은 것: `react`·`react-dom` 19.3.1, `typescript` 7, `eslint` 10, `@types/node` 26(메이저·마이너 변경이라 별도 판단 필요).
- 검증: `npm audit --omit=dev` 취약점 0건.

### Task 102: 큰 파일 분리 — 달력·전기 화면, 도메인 테스트 (2026-11-16)

- 배경: 개선 5번. `calendar-view.tsx` 809줄, `electric-view.tsx` 650줄, `scripts/domain-smoke-test.cjs` 약 5,360줄이라 수정할 때마다 읽는 비용이 컸다.
- 범위: 두 화면 파일과 같은 폴더의 새 파일, 테스트 파일. 동작·문구·모양은 바꾸지 않는다(옮기기만).
- 결과(화면): `calendar-view.tsx` 809 → 362줄, `electric-view.tsx` 650 → 338줄. state와 effect는 원래 파일에 그대로 두고, 옮긴 부분은 props로 받는다.
  - 달력: `calendar-bank-notification-list.tsx`(분류 대기), `calendar-month-grid.tsx`(요일·날짜 칸), `calendar-day-detail.tsx`(선택한 날 목록), `use-calendar-day-gestures.ts`(터치·더블탭·길게 누르기), `calendar-format.ts`.
  - 전기: `electric-rate-form.tsx`(단가), `electric-reading-form.tsx`(입력), `electric-month-summary.tsx`(월 요약), `electric-reading-history.tsx`(기록 목록), `electric-meter-format.ts`.
  - 기존 화면 문자열 검사는 옮긴 파일을 함께 읽도록 대상만 바꿨다(검사 내용은 그대로, 지우거나 약하게 한 것 없음). 월 머리글은 Task 67 검사가 들여쓰기에 의존해 `calendar-view.tsx`에 남겼다.
- 결과(테스트): `scripts/domain-smoke-test.cjs`는 5,361 → 26줄의 진입 파일로 남고(`package.json`·`verify-isolated.mjs`는 그대로), 내용은 `scripts/domain-tests/`의 `harness.cjs`(공통 준비·도구, 731줄)와 순서대로 나눈 8개 파일(`01-`~`08-`, 각 800줄 미만)로 옮겼다. 원래 파일이 주제별로 묶여 있지 않아 원래 순서대로 나눴다.
  - 분리 전후 실행 로그가 같다(116개, 같은 이름·순서). 옛 파일의 빈 줄 아닌 4,932줄이 새 파일들에 모두 있다. 추가된 203줄은 파일 연결(`require`, `module.exports`, 파일별 `eslint-disable`)이다.
- 공통 검증(Task 98~102를 모두 합친 메인 폴더에서): `npm run verify:isolated` exit 0, lint 경고 0. 도메인 116개(111 → 116, 새 5개: Task 98 2개·Task 99 1개·Task 100 2개). PWA 문법, build, 인증 설정, Origin 47, intake 15, route 41. `npm audit --omit=dev` 0건.
- 미실행: 실제 브라우저 화면 확인을 하지 않았다(화면 분리는 코드 대조와 기존 자동 검사로만 확인). iPhone Safari·설치형 PWA 실기기 미검증. 운영 DB 확인 없음. 커밋·push는 승인 전.
- 남긴 것: `CLAUDE.md` 6-1의 "`scripts/domain-smoke-test.cjs` 4800줄" 문구가 실제와 달라졌다(갱신 제안). `docs/TASKS.md`의 Task가 19개라 오래된 항목을 보관본으로 옮길 때가 됐다.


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
- 완료 기준: 제보된 알림이 `card_approval`·금액 22000·메모 `.op*sample ride`로 해석되고, 옛 형식 테스트가 그대로 통과하며 `npm run verify:isolated`가 통과한다.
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
