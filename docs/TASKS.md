# 작업 목록

이 문서는 운영 중인 앱의 현재 작업 단위를 관리한다. 한 번에 하나의 task만 구현하고 완료 기준을 검증한 뒤 다음 task로 이동한다.

- Task 1~116은 `docs/TASKS_ARCHIVE.md`로 옮겼다. 필요한 Task만 `grep -n '^### Task' docs/TASKS_ARCHIVE.md`로 찾아 범위를 읽는다.
- 이 파일에는 최근 Task를 대략 10개만 둔다. 넘으면 오래된 것부터 보관본 끝으로 옮긴다.

## Source에서 개발·운영 관리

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
- 실행하지 못한 항목: iPhone Safari·설치형 PWA·VoiceOver·실제 OS 다크/고대비에서의 상단 배너 안전 영역 배치·당겨서 새로고침 확인창 조작감 실기기 검증 없음. 의존성·DB 변경 없음(`npm audit`, `supabase-access-smoke-test` 생략). (`origin/main` 푸시 `265a5ca`, CI `Quality` #47013837870 성공, Vercel Production Ready 및 SHA 일치, 운영 읽기 전용 smoke 5/5 통과 완료.)

### Task 120: Apple HIG 전 탭(달력·분석·계산·전기·설정)·PWA 아이콘 개선 및 전역 HIG 계약 검증 (2026-12-03)

- 배경: Apple HIG UI/UX 개선 티켓 04~09(`.scratch/apple-hig-ui-polish/issues/04~09-*.md`). 선행 기반(Task 117~119) 위에서 5개 탭(달력·분석·계산·전기·설정)을 `/swarm` 병렬 TDD(Wave 1)로 전환하고, 이어서 PWA 풀블리드 앱 아이콘 개선 및 전역 HIG 계약 검증(Wave 2, 티켓 09)으로 Apple HIG 시리즈 전체를 마무리한다.
- 범위:
  - 티켓 04(달력): `components/calendar/calendar-view.tsx`, `components/calendar/calendar-month-grid.tsx`, `components/calendar/calendar-day-detail.tsx`, `components/calendar/calendar-bank-notification-list.tsx`, `scripts/domain-tests/12-calendar-tab-a11y-dark-mode.cjs`.
  - 티켓 05(분석): `components/analytics/analytics-view.tsx`, `lib/analytics/chart-colors.ts`(신규), `lib/analytics/summary.ts`, `scripts/domain-tests/13-analytics-chart-contrast-a11y.cjs`.
  - 티켓 06(계산): `components/forms/calculator-amount-input.tsx`, `components/forms/exchange-calculator.tsx`, `components/forms/account-balance-card.tsx`, `scripts/domain-tests/14-calculator-copy-dark-mode.cjs`.
  - 티켓 07(전기): `components/electric/electric-view.tsx`, `components/electric/electric-month-summary.tsx`, `components/electric/electric-rate-form.tsx`, `components/electric/electric-reading-form.tsx`, `components/electric/electric-reading-history.tsx`, `components/electric/electric-replacement-dialog.tsx`, `scripts/domain-tests/15-electric-tab-copy-sizing-dark-mode.cjs`.
  - 티켓 08(설정): `components/database/database-view.tsx`, `components/database/bank-memo-rules-section.tsx`, `components/database/use-transaction-search.ts`, `components/settings/currency-selection-section.tsx`, `scripts/domain-tests/16-settings-tab-copy-targets-dark-mode.cjs`.
  - 티켓 09(PWA·전역 계약): `app/icon-image.tsx`, `app/manifest.ts`, `components/pwa/pwa-provider.tsx`(설치 프롬프트 모달 시맨틱 토큰·버튼 순서 통일), `scripts/domain-tests/17-pwa-icon-and-global-hig-contract.cjs`, `scripts/domain-smoke-test.cjs`, 기존 테스트 정합화(`05-transaction-records.cjs`, `06-memo-rules-settings.cjs`, `07-screens-electric-analytics.cjs`), `docs/TASKS.md`, `docs/TASKS_ARCHIVE.md`.
- 완료 기준:
  - 달력·분석·계산·전기·설정 5개 탭 모두 합의된 TDD 심(제스처 대안 버튼, ARIA·이중 부호화, 44px 터치 타겟·12px 간격, 11px+ 최소 글자 크기·`tabular-nums`, 확대 대응 레이아웃, 도메인 한국어 용어 통일, 다크/고대비 시맨틱 토큰·`focus-visible` 링)을 충족한다.
  - PWA 앱 아이콘이 자체 `borderRadius`/`border` 없이 풀블리드 배경과 maskable 안전 여백으로 렌더링되고 `app/manifest.ts`가 접근성 강조색(`#0f7e5f`)을 사용한다.
  - 전역 HIG 계약 테스트가 UI 전체의 9~10px 미사용, `window.confirm` 미사용, 영문·내부 금지 용어 미사용, 하드코딩 라이트 전용 색상 미사용, 라이트·다크·고대비 4개 모드 및 분석 차트 WCAG 2.1 4.5:1+ 명암비를 단언하고 `npm run verify:isolated`가 통과한다.
- 결과:
  - 티켓 04(달력): 날짜 상세 헤더·빈 상태에 44px `+ 소비 입력` 버튼 추가(D-004 더블탭/롱프레스 유지), 날짜 셀 `aria-pressed`·단일 탭/소비 수준 `aria-label`, 소비 수준 뱃지 시맨틱 토큰(4.5:1+) + 시각 기호(`↓`/`•`/`↑`)·`sr-only` 이중 부호화, 오늘 배지·일별 금액 11px+, `tabular-nums`, 월 헤더 연·월 중복 제거, 환경변수 문구 제거, 시맨틱 토큰·`focus-visible` 전환(TDD 4건).
  - 티켓 05(분석): 기존 파이 차트 범례 6색을 유지하면서 배지 텍스트를 `#1f2933`(4.57:1~10.32:1)로 조정, `lib/analytics/chart-colors.ts`에 라이트/다크 4.5:1+ 파이 라벨 색 매핑(`text-[11px]`, 불투명 표면, 좌표 클램프)과 `<svg role="img" aria-label=...>` / 라벨 `aria-hidden="true"` 도입, 월 헤더 중복 제거·빈 상태 안내·`tabular-nums`·시맨틱 토큰 전환(TDD 4건).
  - 티켓 06(계산): 읽기 전용 환산 금액에 44px 복사 버튼(`aria-label`) 추가(기존 더블탭·더블클릭 유지), 환율 상태 카드 고정 폭 제거(`flex-wrap`, `basis-[12rem]`, D-010 유지), 계좌 잔고 카드/수정 대화상자·환율·환차익 전체 `tabular-nums`·시맨틱 토큰·`focus-visible` 적용(D-030 로직 유지, TDD 3건).
  - 티켓 07(전기): `Electricity Price` → `전기 단가` 및 환경변수 문구 제거(`전기 기록` 용어 통일), 월 요약 기준/최근·`kWh` 11px+ 및 일자 입력 `text-sm`(14px+), 월 요약 3개 지표 반응형 그리드·절단 제거·`tabular-nums`, 빈 상태 다음 행동 안내, 전기 탭·교체 확인창 시맨틱 토큰·`focus-visible` 적용(D-027 공식 유지, TDD 3건).
  - 티켓 08(설정): `Customize` → `알림 자동 분류 규칙`, `거래 데이터 관리` → `거래 기록 관리`, `미리보기 내용으로 DB 반영` → `선택 기간 내역 교체` 및 환경변수 문구 제거, 규칙 수정·삭제 44×44px·`gap-3`(12px), 통화 선택 수정/저장/옵션 행 및 기간 세그먼트 44px·`aria-pressed`, `tabular-nums`·시맨틱 토큰·`focus-visible` 전환(TDD 4건).
  - 티켓 09(PWA·전역 계약): `app/icon-image.tsx`에서 `borderRadius`·`border` 제거 및 `renderMoneyIconElement` 공개(풀블리드 `#f8fafc`, `fontSize = 0.52 * size`), `app/manifest.ts` `theme_color: "#0f7e5f"`, 전역 감사에서 발견된 `PwaProvider` 설치 모달의 하드코딩 라이트 색상 및 버튼 순서를 시맨틱 토큰·`[나중에 | 설치]`로 정비, 전역 HIG 계약·4개 모드 명암비 TDD 3건 추가. 기존 문자열 테스트(`05` 1곳, `06` 5곳, `07` 5곳) 정합화 및 `Task 110` 보관본 이동(`docs/TASKS.md` 10개 유지).
- 검증:
  - `npx tsc --noEmit --incremental false`: 통과 (exit 0).
  - `npm run verify:isolated`: 통과 (exit 0: lint 0 경고, 도메인 165건 [신규 21건 포함], PWA 문법, 프로덕션 빌드, 인증 설정, Origin 49, 단축어 intake 15, route 50).
- 실행하지 못한 항목: iPhone Safari·설치형 PWA·VoiceOver·OS 다크/고대비·200% 글꼴 확대·홈 화면 아이콘 마스킹 실기기 검증 없음. 의존성·DB 변경 없음(`npm audit`, `supabase-access-smoke-test` 생략). 커밋·push·CI·Vercel 배포는 사용자 승인 전.

### Task 121: iPhone PWA 실기기 피드백 반영 및 설정 탭 테마 선택 추가 (2026-12-03)

- 배경: Apple HIG 시리즈(Task 117~120) 운영 배포 후 iPhone PWA·Safari 실기기 확인에서 나온 5건의 개선 요청 반영.
- 범위:
  - PWA 상단 안전 영역: `app/layout.tsx`, `app/globals.css`, `components/layout/app-shell.tsx`.
  - 완료 배너 자동 소멸: `components/transactions/transaction-save-complete-popup.tsx`.
  - 달력 탭 정리·입력칸 포커스 테두리 통일: `components/calendar/calendar-day-detail.tsx`, `components/calendar/calendar-month-grid.tsx`, `components/calendar/calendar-view.tsx`, `components/calendar/calendar-quick-add-sheet.tsx`, `components/transactions/transaction-edit-sheet.tsx`, `components/database/bank-memo-rules-section.tsx`, `components/database/database-view.tsx`, `components/settings/currency-selection-section.tsx`, `components/electric/electric-rate-form.tsx`.
  - 분석 탭 파이 라벨 겹침 해소: `lib/analytics/pie-labels.ts`(신규), `components/analytics/analytics-view.tsx`.
  - 설정 탭 테마 선택: `lib/ui/theme.ts`(신규), `components/settings/theme-selection-section.tsx`(신규), `components/database/database-view.tsx`, `app/layout.tsx`, `app/globals.css`.
  - 테스트·문서: `scripts/domain-tests/18-real-device-feedback-fixes.cjs`(신규), `scripts/domain-smoke-test.cjs`, 기존 테스트 정합화(`11`, `12`, `17`), `docs/TASKS.md`, `docs/TASKS_ARCHIVE.md`.
- 완료 기준:
  - iOS PWA 상단 Dynamic Island 걸림·블러 방지를 위해 `viewportFit: "cover"`와 PWA 모드 전용 비스크롤 상단 안전 영역 가드가 적용된다(Safari·데스크톱 영향 없음).
  - `TransactionSaveCompletePopup`이 기본 1.8초 후 자동 닫히고, 수동 닫기·언마운트·리렌더 시 타이머가 안전하게 정리된다.
  - 달력 탭의 `+ 소비 입력` 버튼·일별 기호(`↓`/`•`/`↑`)·녹색 점선(`border-dashed`)이 제거되고, 달력 셀 금액(`10px`, 셀 `px-0.5`)과 바텀 시트 입력칸 4변 균일 포커스 테두리(`-mx-1 px-1 py-1`, `appearance-none`)가 적용된다.
  - 분석 탭 파이 차트 라벨 레이아웃(`computePieLabelPositions`)이 극단 분포에서도 라벨 간 겹침 0건·컨테이너 내부 유지와 지시선 연결을 보장한다.
  - 설정 탭에서 `기기 자동 / 라이트 / 다크` 3가지 테마를 선택할 수 있고 `localStorage`(`rhojoonviet.theme`)·`html[data-theme]`·`theme-color`·`globals.css` 강제 모드/고대비 명암비(4.5:1+)가 모두 일관되게 동작한다.
  - 합의된 5개 TDD 심 테스트와 `npx tsc --noEmit --incremental false`, `npm run verify:isolated`가 모두 통과한다.
- 결과:
  - 심 1(iOS PWA 상단 안전 영역): `app/layout.tsx` `viewport`에 `viewportFit: "cover"` 추가, `app/globals.css`에 `.pwa-top-safe-guard`(`env(safe-area-inset-top, 0px)` 및 `@media (display-mode: standalone)`에서 `max(0.75rem, env(safe-area-inset-top, 0px))`) 추가, `components/layout/app-shell.tsx`의 PWA(`!nativeScroll`) 모드 스크롤 영역(`[data-app-scroller]`) 위에 모바일 전용 비스크롤 상단 가드(`data-pwa-top-guard`)를 배치해 Dynamic Island 걸림·블러를 차단(Safari `native-safari`·데스크톱 영향 없음).
  - 심 2(완료 배너 자동 소멸): `components/transactions/transaction-save-complete-popup.tsx`에 기본 1.8초(`DEFAULT_AUTO_CLOSE_MS = 1_800`) 자동 닫힘 타이머 추가(달력·분석·전기·알림 자동 분류 규칙 4개 화면 전체 일괄 적용). `onCloseRef`로 부모 리렌더 시 타이머 초기화를 막고 언마운트 시 `clearTimeout` 정리, 수동 44px 닫기 버튼 유지.
  - 심 3(달력 탭 정리·입력칸 포커스 테두리 통일): `CalendarDayDetail`의 `+ 소비 입력` 버튼(헤더·빈 상태) 및 `CalendarView`의 미사용 핸들러 제거(D-004 제스처 유지). `CalendarMonthGrid`의 `↓`/`•`/`↑` 기호 및 녹색 `border-dashed` 제거(`sr-only`/`aria-label` 유지), 셀 좌우 패딩 `px-0.5`·금액 뱃지 `text-[10px]`로 PWA 7열 금액 잘림 해소. 바텀 시트 3곳(`calendar-quick-add-sheet.tsx`, `transaction-edit-sheet.tsx`, `bank-memo-rules-section.tsx`) 스크롤 영역(`overflow-y-auto`)에 `-mx-1 px-1 py-1` 내부 여백을 추가해 바깥쪽 2px 포커스 링 좌우 잘림을 해소하고, 누락 입력칸(`bank-memo-rules-section.tsx`, `database-view.tsx`, `currency-selection-section.tsx`, `electric-rate-form.tsx`)에 `appearance-none`을 통일.
  - 심 4(분석 탭 파이 라벨 겹침 해소): `lib/analytics/pie-labels.ts`(`computePieLabelPositions`)를 추가해 좌·우 반원 컬럼별 세로 충돌 해소(최소 간격·상하 클램프) 좌표를 계산하고, `AnalyticsView` `PieChart`에 SVG 지시선(`<polyline>`)과 겹침 없는 라벨 배치를 적용.
  - 심 5(설정 탭 테마 선택): `lib/ui/theme.ts`(`rhojoonviet.theme`, `data-theme`, `theme-color` 메타 동기화, FOUC 방지 `THEME_INIT_SCRIPT`), `app/layout.tsx`(초기화 스크립트 주입·`suppressHydrationWarning`), `app/globals.css`(`:root[data-theme="dark"]`·`:root:not([data-theme="light"])`·강제 다크 고대비·Tailwind v4 `@custom-variant dark`), `components/settings/theme-selection-section.tsx`(설정 탭 3버튼 세그먼트 `기기 자동 / 라이트 / 다크`, 44px, `aria-pressed`) 추가 및 `DatabaseView`에 연결.
  - 테스트·문서: `scripts/domain-tests/18-real-device-feedback-fixes.cjs`(TDD 5건) 추가 및 `domain-smoke-test.cjs` 등록, 기존 테스트 정합화(`06`, `12`, `17` 달력 셀 `10px` 1곳 예외 허용), `Task 111` → `docs/TASKS_ARCHIVE.md` 이동(`docs/TASKS.md` 10개 유지).
- 검증:
  - `npx tsc --noEmit --incremental false`: 통과 (exit 0).
  - `npm run verify:isolated`: 통과 (exit 0: ESLint 0 경고, 도메인 170건 [165→170, 신규 5건], PWA 문법, 프로덕션 빌드, 인증 설정, Origin 49, 단축어 intake 15, route 50).
- 실행하지 못한 항목: iPhone 설치형 PWA·Safari에서의 Dynamic Island 상단 여백·완료 배너 1.8초 체감·달력 10px 금액 폭·바텀 시트 입력칸 테두리·파이 차트 라벨·설정 탭 테마 전환 실기기 재검증 없음. 의존성·DB 변경 없음(`npm audit`, `supabase-access-smoke-test` 생략). 커밋·push·배포는 사용자 승인 전.

### Task 122: 실기기 2차 후속 — 버리기 확인 팝업 포커스·문구 개선, 완료 팝업 복원, 분석 파이 차트 확대·최적화 (2026-12-06)

- 배경: Task 121 iPhone PWA 실기기 정상 동작 확인 후 사용자 추가 수정 요청 3건 반영(함께 요청된 병합 완료 원격 작업 브랜치 17개 정리는 선행 완료).
- 범위:
  - 버리기 확인 팝업: `components/ui/action-button.tsx`, `components/ui/confirm-dialog.tsx`, `components/calendar/calendar-quick-add-sheet.tsx`, `components/transactions/transaction-edit-sheet.tsx`.
  - 저장·수정·삭제 완료 팝업 복원: `components/transactions/transaction-save-complete-popup.tsx`.
  - 분석 탭 파이 차트 확대·최적화: `lib/analytics/pie-labels.ts`, `components/analytics/analytics-view.tsx`.
  - 테스트·문서: `scripts/domain-tests/10-bottom-sheet-form-consistency.cjs`, `scripts/domain-tests/11-nonblocking-feedback-confirm-dialogs.cjs`, `scripts/domain-tests/18-real-device-feedback-fixes.cjs`, `docs/TASKS.md`, `docs/TASKS_ARCHIVE.md`.
- 완료 기준:
  - 소비 입력·수정 시트의 미저장 내용 버리기 확인 팝업은 확인 버튼(`확인`)에 기본 포커스가 위치해 Enter로 즉시 버릴 수 있고, `버리기` 텍스트는 `확인`으로 바뀌며 불필요한 안내 문구가 제거된다(삭제 확인 등 기존 `ConfirmDialog`는 기본 포커스 `취소` 유지).
  - 저장·수정·삭제 완료 알림(`TransactionSaveCompletePopup`)이 기존 중앙 오버레이 팝업(아무 곳 탭·Enter/Escape 닫힘, 마운트 자동 포커스)으로 복원되면서 라이트·다크 시맨틱 토큰을 유지한다.
  - 분석 탭 원 그래프 크기가 기존(Task 121)보다 크게 확대(지름 200px 이상)되고, 극단 분포에서도 카테고리 라벨 겹침 0건·컨테이너 내부 유지와 자연스러운 원형 배치·지시선 UI/UX를 충족한다.
  - `npx tsc --noEmit --incremental false` 및 `npm run verify:isolated`를 모두 통과한다.
- 결과:
  - 병합 완료 원격 작업 브랜치 17개 삭제 완료(`origin/main`, `origin/HEAD`만 유지).
  - 버리기 확인 팝업: `ActionButton`에 `ComponentPropsWithRef<"button">`과 `focus-visible` 링을 적용하고, `ConfirmDialog`에 `defaultFocus?: "cancel" | "confirm"`(기본 `"cancel"`)을 추가. 소비 입력(`CalendarQuickAddSheet`)·소비 수정(`TransactionEditSheet`)의 버리기 확인 팝업에 `confirmLabel="확인"`, `defaultFocus="confirm"`을 연결하고 안내 문구(`description`)를 제거(삭제 확인 등 기존 `ConfirmDialog`는 `취소` 기본 포커스 유지).
  - 완료 팝업 복원: `TransactionSaveCompletePopup`을 기존 화면 중앙 오버레이 팝업(`data-app-overlay`, 마운트 자동 포커스, 클릭·Enter·Escape 닫힘)으로 복원하고 라이트·다크·고대비 시맨틱 토큰(`--overlay`, `--surface-elevated`, `--border`, `--foreground`, `--text-secondary`, `--accent-*`, `--danger-*`)을 적용.
  - 분석 탭 파이 차트 확대·최적화: `lib/analytics/pie-labels.ts` 좌표계를 `340×280`, `r=80`, `strokeWidth=48`(외경 지름 `208px`, Task 121의 `128px` 대비 지름 +62.5%·면적 2.64배 확대)로 키우고, 좌·우 고정 컬럼 대신 도넛 외곽 원호(`computeArcX`)와 클러스터 단위 충돌 해소(`resolveSideCollisions`)로 자연스러운 원형 배치·단일 카테고리 정중앙 배치·겹침 0건을 구현. 충돌로 밀린 라벨에만 짧은 지시선과 기준점(`needsLeaderLine`)을 표시하고 라벨을 pill 형태(`rounded-full`)로 다듬음(`AnalyticsView` 섹션 패딩 `px-2 py-3`).
  - 테스트·문서: `10-bottom-sheet-form-consistency.cjs`, `11-nonblocking-feedback-confirm-dialogs.cjs`, `18-real-device-feedback-fixes.cjs`를 새 정책에 맞춰 정합화하고 `ConfirmDialog` `defaultFocus` 및 소비 입력·수정 버리기 팝업 회귀 테스트를 추가(도메인 170→171건). `Task 112`를 `docs/TASKS_ARCHIVE.md`로 이동(`docs/TASKS.md` 10개 유지).
- 검증:
  - `npx tsc --noEmit --incremental false`: 통과 (exit 0).
  - `npm run verify:isolated`: 통과 (exit 0: ESLint 0 경고, 도메인 171건, PWA 문법, 프로덕션 빌드 9.7s, 인증 설정, Origin 49, 단축어 intake 15, route 50). 로그 `.scratch/verify-task122.log`.
- 실행하지 못한 항목: iPhone 설치형 PWA·Safari·데스크톱 브라우저에서 버리기 팝업 Enter 즉시 닫기, 완료 팝업 복원 표시(라이트/다크), 분석 탭 원 그래프 크기·라벨 배치 실기기 화면 확인 없음. 의존성·DB 변경 없음(`npm audit`, `supabase-access-smoke-test` 생략). 커밋·push·배포는 사용자 승인 전.

### Task 123: Public 저장소 전환 보안 조치 — 은행 알림 샘플 익명화 및 GitHub Push Protection 활성화 (2026-12-15)

- 배경: 저장소를 public으로 전환한 뒤 보안 점검에서 확인된 필수 조치(GitHub Secret Scanning·Push Protection 활성화, 테스트·주석·보관본에 남은 실제 은행 알림 원문 및 잔액 예시 익명화) 반영.
- 범위:
  - 주석·테스트·문서 익명화: `lib/bank-notification/parse.ts`, `lib/account-balance/amount.ts`, `scripts/domain-tests/04-origin-pullrefresh-bank.cjs`, `scripts/domain-tests/06-memo-rules-settings.cjs`, `scripts/domain-tests/harness.cjs`, `scripts/route-smoke-test.mjs`, `docs/TASKS.md`, `docs/TASKS_ARCHIVE.md`.
  - 원격 저장소 보안 설정: GitHub `ryunerho/rhojoonviet`의 `secret_scanning`·`secret_scanning_push_protection` 활성화.
- 완료 기준:
  - 워킹트리 내 실제 은행 알림 영문 실명·계좌/카드 끝자리·거래 참조코드·실제 잔액 예시가 모두 합성 샘플로 교체된다(앱 동작 변경 없음).
  - `npm run verify:isolated`가 exit 0으로 통과한다.
  - GitHub 저장소 `secret_scanning`·`secret_scanning_push_protection`이 `enabled` 상태다.
- 결과:
  - GitHub API(`PATCH /repos/ryunerho/rhojoonviet`)로 `secret_scanning` 및 `secret_scanning_push_protection`을 `enabled`로 전환 확인.
  - 테스트·주석·보관본 7개 파일의 실제 은행 알림 원문(영문 실명, 계좌·카드 끝자리, 참조코드, 실제 가맹점·잔액 예시)을 파싱 테스트 계약을 유지하는 합성 샘플(`SAMPLE USER`, `**1234`, `**01`/`**02`, `SAMPLE FOOD MARKET` 등)로 교체하고 `Task 113`을 `docs/TASKS_ARCHIVE.md`로 이동(`docs/TASKS.md` 10개 유지).
- 검증:
  - `git grep` 교차 점검: 워킹트리 내 실제 은행 알림·잔액 문자열 0건(`CLEAN`).
  - `npm run verify:isolated`: 통과 (exit 0: ESLint 0 경고, 도메인 171건, PWA 문법, 프로덕션 빌드 10.3s·TypeScript 18.0s, 인증 설정, Origin 49, 단축어 intake 15, route 50). 로그 `.scratch/verify-task123.log`.
- 실행하지 못한 항목: Vercel `APP_ACCESS_PASSWORD`·`BANK_NOTIFICATION_TOKEN` 강도 확인·교체(Vercel Secret 원값 열람 불가 및 iPhone 로그인·iOS 단축어 동시 갱신 필요로 사용자 직접 확인 대상). 의존성·DB 변경 없음(`npm audit`, `supabase-access-smoke-test` 생략).

### Task 124: 카드 승인 알림 `가맹점명` 라벨 변경 대응 (2026-12-16)

- 배경: 사용자 제보. 2026-12-15 오후부터 SOL VN 카드 승인 알림의 가맹점 항목 이름이 `가게`에서 `가맹점명`으로 바뀌면서 최근 카드 결제 알림 2건(12-15·12-16)이 "해석 불가"로 접수됐다.
- 범위: `lib/bank-notification/parse.ts`(항목형 카드 승인 정규식의 가맹점 라벨에 `가맹점명`·`가맹점` 및 날짜/시각 구분자 `/` 허용), `scripts/domain-tests/04-origin-pullrefresh-bank.cjs`, `docs/TASKS.md`, `docs/TASKS_ARCHIVE.md`(Task 114 보관본 이동). API·DB·화면은 바꾸지 않는다.
- 완료 기준:
  - `가맹점명`·`가맹점`·`가게` 라벨과 날짜/시각 공백·`/` 구분자 모두 `card_approval`로 정상 해석된다.
  - 가맹점 라벨 누락(복수 단어 가맹점 포함)·빈 가맹점·금액 오류·USD 등 무효 알림은 전처럼 `unparsed`를 유지한다.
  - `npm run verify:isolated`가 exit 0으로 통과한다.
- 결과:
  - `lib/bank-notification/parse.ts`: `CARD_APPROVAL_LABELED`의 가맹점 라벨을 `가게` 고정에서 `(?:가게|가맹점명?)`으로 확장하고, 날짜와 시각 사이 구분자도 공백과 `/`(`[ /]`)를 모두 허용하도록 수정(과거 11-26 `/` 구분자 변형 포함 대응). 가맹점 라벨이 임의 단어로 느슨해지지 않도록 명시된 라벨만 허용해 라벨 누락·복수 단어 가맹점 오파싱을 방지.
  - `scripts/domain-tests/04-origin-pullrefresh-bank.cjs`: 익명화 샘플로 `가맹점명`(한 줄·줄바꿈 분리), `가맹점`, 날짜/시각 `/` 구분자 정상 케이스 4건과 `가맹점명` 빈 값·복수 단어 라벨 누락 무효 케이스 2건 추가.
  - `Task 114`를 `docs/TASKS_ARCHIVE.md` 끝으로 이동해 `docs/TASKS.md`를 10개 유지.
- 검증:
  - `npm run verify:isolated`: 통과 (exit 0: ESLint 0 경고, 도메인 171건, PWA 문법, 프로덕션 빌드 9.1s·TypeScript 8.0s, 인증 설정, Origin 49, 단축어 intake 15, route 50). 로그 `.scratch/verify-task124.log`.
- 실행하지 못한 항목: 실제 iOS 단축어 접수 확인 없음(배포 후 다음 카드 결제 알림으로 확인). 이미 "해석 불가"로 접수된 12-15·12-16 알림 2건은 DB 조회 결과 모두 `registered`로 처리 완료되어 운영 DB는 변경하지 않았다. 의존성·DB 변경 없음(`npm audit`, `supabase-access-smoke-test` 생략). 커밋·push는 사용자 승인 전.

### Task 125: 달력·분석 상세 거래별 보조 금액 표시 (2026-12-19)

- 범위는 달력의 날짜별 상세와 분석의 카테고리별 상세 거래 행이다. 기존 합계, 환산 방식과 저장 데이터는 유지한다.
- 완료 기준은 VND 선택 시 각 거래에 VND를 굵게, 저장된 KRW를 그 아래 작은 글씨로 표시하는 것이다. 통화를 전환하면 상세 합계와 같은 순서를 따르고, 보조 통화가 없으면 한 줄만 표시한다.
- 두 탭에 공통 `TransactionDetailAmount`를 적용했다. 상세 합계와 같은 통화 순서로 금액을 오른쪽에 정렬하고, 보조 금액은 메모와 같은 크기와 색으로 표시한다. 기존 금액 표시 함수를 사용하며 과거 원화 금액은 재계산하지 않는다.
- 달력과 분석의 렌더링 테스트에 두 금액의 순서와 글자 크기 검사를 추가했다. 달력에서는 KRW 전환과 보조 통화가 없는 경우도 확인했다. Task 115는 보관본으로 옮겼다.
- `IS_WEBPACK_TEST=1 npm run verify:isolated` 통과(exit 0). ESLint, 도메인 171건, PWA 문법, Webpack 빌드, TypeScript, 인증 설정과 경로 50건을 확인했다. 기본 `npm run verify:isolated`는 Google Fonts 다운로드 실패 후 재시도에서 Turbopack 내부 포트 바인딩 제한으로 중단됐다.
- Chrome 헤드리스에서 합성 거래와 긴 메모로 두 탭의 320·375·390·430px 화면을 검사했다. 총 32개 행에서 금액 겹침·잘림 없이 오른쪽 정렬을 확인했다. Chrome 종료 시간 초과 전에 출력된 검사 결과를 별도로 검증했다.
- iPhone Safari·설치형 PWA·VoiceOver 실기기 검증, 커밋·배포는 하지 않았다. 의존성·DB 변경은 없다.

### Task 126: 달력 날짜 행 강조와 분석 일평균 금액 배치 (2026-12-19)

- 미리보기 피드백을 반영해 오늘은 해당 날짜 칸의 숫자 행만 강조하고, 소비 입력은 기존 더블탭·길게 누르기·더블클릭으로 유지한다. 분석은 총 소비 라벨 오른쪽과 통화 토글 위에 주거비 제외 일평균 금액만 표시한다.
- 완료 기준은 소비 입력 버튼과 평균 설명 문구 제거, 확대 시 상세 합계 줄바꿈 유지, 설정 관련 수정 원복이다. 달력 요일·날짜 크기는 12px·13px, 금액은 기존 10px와 표기를 유지한다. 개별 거래 행, 계산·전기 탭, 공통 디자인과 금액 계산 방식은 변경하지 않는다.
- 오늘 날짜의 숫자 행은 상단 헤더와 같은 녹색 배경과 흰색 글자를 사용한다. 달력과 분석에서 좁은 화면의 상세 합계는 다음 줄로 이동한다. 분석의 총 소비 행 오른쪽에 보조 글씨로 평균 금액을 표시하고 그 아래에 통화 토글을 오른쪽 정렬했다. 월 총액의 보조 통화는 유지했다. Task 116은 보관본으로 옮겼다.
- 설정 화면, 설정 바로가기용 앱 셸과 계산·전기 탭 제목, 관련 테스트가 작업 전 버전과 일치함을 확인했다.
- `IS_WEBPACK_TEST=1 npm run verify:isolated` 통과(exit 0). ESLint, 도메인 171건, PWA 문법, Webpack 빌드, TypeScript, 인증 설정, Origin 49건, 단축어 접수 15건, 경로 50건을 확인했다.
- Chrome 헤드리스에서 합성 거래로 화면 너비 320·375·390·430px와 루트 글자 크기 100·125·150·200%를 조합한 16건을 확인했다. 날짜 행과 상세 합계가 화면 안에 들어오고 평균 금액은 총 소비와 같은 줄에서 통화 토글 위에 오른쪽 정렬됐다. 달력의 긴 소비 금액은 기존 말줄임 처리를 유지한다.
- iPhone Safari·설치형 PWA·VoiceOver 실기기 검증, 커밋·배포는 진행하지 않았다. 의존성과 DB 변경은 없다.
- 최종 색상 변경 후 미리보기와 분리한 프로젝트 내부 사본에서 같은 격리 검증을 다시 통과했다. 미리보기의 헤더와 오늘 날짜가 동일한 색상 변수 두 개를 사용하며, 라이트·다크 모드 기본 명암비는 모두 5.04:1이다.
