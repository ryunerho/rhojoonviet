/* eslint-disable @typescript-eslint/no-require-imports */

const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const { requireProject, test } = require("./harness.cjs");

const FORBIDDEN_LIGHT_HARDCODES =
  /(?:^|[\s"])(bg-white|bg-slate-50|bg-slate-100|bg-slate-950\/35|bg-slate-950|bg-red-50|text-slate-950|text-slate-900|text-slate-700|text-slate-600|text-slate-500|text-slate-400|text-red-600|border-slate-300|border-slate-200)(?=[\s"])/;

test("바텀 시트 스와이프 판정은 거리·속도 경계값, 가로/내부 스크롤 무시, busy·draft 분기를 정확히 처리한다", () => {
  const { measureSheetSwipeDrag, resolveSheetSwipeDismiss } = requireProject("lib/ui/bottom-sheet-swipe.ts");

  // 드래그 추적: 작은 흔들림·위 방향·가로 우세·내부 스크롤 중에는 비활성
  assert.deepEqual(measureSheetSwipeDrag({ dx: 0, dy: 9, scrollTop: 0 }), { active: false, offsetY: 0 });
  assert.deepEqual(measureSheetSwipeDrag({ dx: 0, dy: -20, scrollTop: 0 }), { active: false, offsetY: 0 });
  assert.deepEqual(measureSheetSwipeDrag({ dx: 40, dy: 50, scrollTop: 0 }), { active: false, offsetY: 0 });
  assert.deepEqual(measureSheetSwipeDrag({ dx: 0, dy: 50, scrollTop: 1 }), { active: false, offsetY: 0 });

  const dragging = measureSheetSwipeDrag({ dx: 6, dy: 50, scrollTop: 0 });
  assert.equal(dragging.active, true);
  assert.equal(dragging.offsetY, 40);

  // 거리 임계값(96px) 경계
  assert.equal(
    resolveSheetSwipeDismiss({ dx: 0, dy: 95, durationMs: 400, scrollTop: 0, busy: false, draft: false }),
    "ignore",
  );
  assert.equal(
    resolveSheetSwipeDismiss({ dx: 0, dy: 96, durationMs: 400, scrollTop: 0, busy: false, draft: false }),
    "close",
  );

  // 속도 임계값(최소 거리 32px + 0.45 px/ms) 경계 및 durationMs <= 0 0나누기 방어
  assert.equal(
    resolveSheetSwipeDismiss({ dx: 0, dy: 31, durationMs: 50, scrollTop: 0, busy: false, draft: false }),
    "ignore",
  );
  assert.equal(
    resolveSheetSwipeDismiss({ dx: 0, dy: 32, durationMs: 70, scrollTop: 0, busy: false, draft: false }),
    "close",
  );
  assert.equal(
    resolveSheetSwipeDismiss({ dx: 0, dy: 32, durationMs: 72, scrollTop: 0, busy: false, draft: false }),
    "ignore",
  );
  assert.equal(
    resolveSheetSwipeDismiss({ dx: 0, dy: 40, durationMs: 0, scrollTop: 0, busy: false, draft: false }),
    "ignore",
  );
  assert.equal(
    resolveSheetSwipeDismiss({ dx: 0, dy: 100, durationMs: 0, scrollTop: 0, busy: false, draft: false }),
    "close",
  );

  // 가로 스크롤 오인 방지(|dx| > dy * 0.65), 위 스와이프, 내부 스크롤 최상단 아님, busy 상태 무시
  assert.equal(
    resolveSheetSwipeDismiss({ dx: 80, dy: 120, durationMs: 200, scrollTop: 0, busy: false, draft: false }),
    "ignore",
  );
  assert.equal(
    resolveSheetSwipeDismiss({ dx: -80, dy: 120, durationMs: 200, scrollTop: 0, busy: false, draft: false }),
    "ignore",
  );
  assert.equal(
    resolveSheetSwipeDismiss({ dx: 70, dy: 120, durationMs: 200, scrollTop: 0, busy: false, draft: false }),
    "close",
  );
  assert.equal(
    resolveSheetSwipeDismiss({ dx: 0, dy: -120, durationMs: 150, scrollTop: 0, busy: false, draft: false }),
    "ignore",
  );
  assert.equal(
    resolveSheetSwipeDismiss({ dx: 0, dy: 120, durationMs: 150, scrollTop: 1, busy: false, draft: false }),
    "ignore",
  );
  assert.equal(
    resolveSheetSwipeDismiss({ dx: 0, dy: 140, durationMs: 120, scrollTop: 0, busy: true, draft: false }),
    "ignore",
  );

  // draft 존재 시 거리·속도 어느 조건으로 닫더라도 버리기 확인 요청으로 분기
  assert.equal(
    resolveSheetSwipeDismiss({ dx: 0, dy: 100, durationMs: 400, scrollTop: 0, busy: false, draft: true }),
    "confirm-discard",
  );
  assert.equal(
    resolveSheetSwipeDismiss({ dx: 0, dy: 40, durationMs: 60, scrollTop: 0, busy: false, draft: true }),
    "confirm-discard",
  );
});

test("거래 기록 입력·수정 시트 draft 판정은 초기값 대비 실제 변경만 감지한다", () => {
  const { hasQuickAddDraft, hasTransactionEditDraft } = requireProject("lib/transactions/sheet-draft.ts");

  const emptyQuickAdd = {
    amountInput: "",
    category: "식비",
    spentDate: "2026-12-02",
    memo: "",
    initialAmount: "",
    initialCategory: "식비",
    initialSpentDate: "2026-12-02",
    initialMemo: "",
  };

  // 일반 소비 입력: 초기 상태·공백만 입력은 미저장 변경 아님
  assert.equal(hasQuickAddDraft(emptyQuickAdd), false);
  assert.equal(hasQuickAddDraft({ ...emptyQuickAdd, memo: "   " }), false);

  // 금액·카테고리·날짜·메모 중 하나라도 바뀌면 draft=true
  assert.equal(hasQuickAddDraft({ ...emptyQuickAdd, amountInput: "50000" }), true);
  assert.equal(hasQuickAddDraft({ ...emptyQuickAdd, category: "생활" }), true);
  assert.equal(hasQuickAddDraft({ ...emptyQuickAdd, spentDate: "2026-12-01" }), true);
  assert.equal(hasQuickAddDraft({ ...emptyQuickAdd, memo: "점심" }), true);

  // 알림 등록 모드: 초기 채워진 값 그대로면 false, 수정하면 true
  const notificationQuickAdd = {
    amountInput: "22000",
    category: "생활",
    spentDate: "2026-12-02",
    memo: "쇼피",
    initialAmount: "22000",
    initialCategory: "생활",
    initialSpentDate: "2026-12-02",
    initialMemo: "쇼피",
  };
  assert.equal(hasQuickAddDraft(notificationQuickAdd), false);
  assert.equal(hasQuickAddDraft({ ...notificationQuickAdd, memo: " 쇼피 " }), false);
  assert.equal(hasQuickAddDraft({ ...notificationQuickAdd, amountInput: "25000" }), true);
  assert.equal(hasQuickAddDraft({ ...notificationQuickAdd, memo: "" }), true);

  // 소비 수정 시트: 원래 거래 기록과 같으면 false, 변경하면 true, 되돌리면 다시 false
  const original = {
    spentDate: "2026-12-02",
    category: "식비",
    inputAmount: "50000",
    memo: "쌀국수",
  };
  assert.equal(hasTransactionEditDraft(original, { ...original }), false);
  assert.equal(hasTransactionEditDraft(original, { ...original, memo: " 쌀국수 " }), false);
  assert.equal(hasTransactionEditDraft(original, { ...original, inputAmount: "55000" }), true);
  assert.equal(hasTransactionEditDraft(original, { ...original, category: "생활" }), true);
  assert.equal(hasTransactionEditDraft(original, { ...original, spentDate: "2026-12-01" }), true);
  assert.equal(hasTransactionEditDraft(original, { ...original, memo: "분짜" }), true);
});

test("BottomSheet·CategoryChips·MemoField는 그랩바·반응형 칩·포커스 링·시맨틱 토큰 계약을 충족한다", () => {
  const { BottomSheet } = requireProject("components/ui/bottom-sheet.tsx");
  const { CategoryChips } = requireProject("components/ui/category-chips.tsx");
  const { MemoField } = requireProject("components/ui/memo-field.tsx");

  // 1. BottomSheet: 그랩바, 시맨틱 오버레이·상승 표면·제목·닫기 버튼(44px + focus-visible)
  const sheetHtml = renderToStaticMarkup(
    React.createElement(
      BottomSheet,
      {
        dialogRef: null,
        titleId: "sheet-test-title",
        eyebrow: "소비 입력",
        title: "12월 2일 (수)",
        busy: false,
        draft: true,
        closeDisabled: false,
        onClose: () => {},
      },
      React.createElement("p", null, "본문"),
    ),
  );

  assert.match(sheetHtml, /data-sheet-grabber/, "상단 그랩바가 렌더링되어야 합니다");
  assert.match(sheetHtml, /data-sheet-drag-handle/, "그랩바·헤더 드래그 핸들 영역이 있어야 합니다");
  assert.match(sheetHtml, /data-pull-refresh-draft="true"/);
  assert.match(sheetHtml, /bg-\[var\(--overlay\)\]/);
  assert.match(sheetHtml, /bg-\[var\(--surface-elevated\)\]/);
  const closeButtonMatch = sheetHtml.match(/<button[^>]*aria-label="닫기"[^>]*>/);
  assert.ok(closeButtonMatch, "닫기 버튼이 렌더링되어야 합니다");
  assert.match(closeButtonMatch[0], /\bh-11\b/);
  assert.match(closeButtonMatch[0], /\bw-11\b/);
  assert.match(closeButtonMatch[0], /focus-visible:ring-2/);
  assert.doesNotMatch(sheetHtml, FORBIDDEN_LIGHT_HARDCODES);

  // 2. CategoryChips: 고정 6열 제거, rem 기반 반응형 자동 배치, 최소 44px 높이, 시맨틱 토큰·focus-visible
  const chipsHtml = renderToStaticMarkup(
    React.createElement(CategoryChips, { value: "식비", onChange: () => {} }),
  );
  assert.doesNotMatch(chipsHtml, /\bgrid-cols-6\b/, "고정 6열은 텍스트 200% 확대 시 잘리므로 사용하지 않습니다");
  assert.match(chipsHtml, /auto-fit|flex-wrap/, "좁은 폭·확대 대응 반응형 열 배치 또는 줄바꿈이 있어야 합니다");
  assert.match(chipsHtml, /\bmin-h-11\b/);
  assert.match(chipsHtml, /aria-pressed="true"/);
  assert.match(chipsHtml, /focus-visible:ring-2/);
  assert.doesNotMatch(chipsHtml, FORBIDDEN_LIGHT_HARDCODES);

  // 3. MemoField: 시맨틱 토큰 및 focus-visible 링 적용
  const memoHtml = renderToStaticMarkup(
    React.createElement(MemoField, {
      value: "쌀국수",
      onChange: () => {},
      submitBlocked: false,
      placeholder: "선택 입력",
    }),
  );
  assert.match(memoHtml, /<textarea[^>]*focus-visible:ring-2/);
  assert.match(memoHtml, /aria-label="메모 지우기"[^>]*focus-visible:ring-2/);
  assert.doesNotMatch(memoHtml, FORBIDDEN_LIGHT_HARDCODES);
});

function renderWithSheetProviders(element) {
  const { PwaProvider } = requireProject("components/pwa/pwa-provider.tsx");
  const { AppSettingsProvider } = requireProject("components/settings/app-settings-provider.tsx");

  return renderToStaticMarkup(
    React.createElement(
      PwaProvider,
      null,
      React.createElement(AppSettingsProvider, null, element),
    ),
  );
}

function extractFormButtons(html) {
  const formMatch = html.match(/<form[\s\S]*?<\/form>/);
  assert.ok(formMatch, "시트 안에 <form>이 렌더링되어야 합니다");
  const buttonBlocks = formMatch[0].match(/<button[\s\S]*?<\/button>/g) ?? [];
  return buttonBlocks.map((block) => block.replace(/<[^>]+>/g, "").trim());
}

test("소비 입력·수정 시트는 필드 순서·금액 라벨·2버튼 바 순서·다크 토큰·포커스 링·draft 보호가 일관된다", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const { rootDir } = require("./harness.cjs");
  const { CalendarQuickAddSheet } = requireProject("components/calendar/calendar-quick-add-sheet.tsx");
  const { TransactionEditSheet } = requireProject("components/transactions/transaction-edit-sheet.tsx");

  const quickAddHtml = renderWithSheetProviders(
    React.createElement(CalendarQuickAddSheet, {
      initialDate: "2026-12-02",
      onClose: () => {},
      onQueued: () => {},
      onSaved: () => {},
    }),
  );

  const quickAddNotificationHtml = renderWithSheetProviders(
    React.createElement(CalendarQuickAddSheet, {
      initialDate: "2026-12-02",
      bankNotification: {
        id: "notif-1",
        kind: "card_approval",
        amountVnd: "22000",
        spentDate: "2026-12-02",
        memo: "쇼피",
        category: "식비",
        receivedAt: "2026-12-02T08:00:00Z",
        rawText: "Debit정상승인 22,000 VND 쇼피",
      },
      onDismissBankNotification: async () => {},
      onClose: () => {},
      onQueued: () => {},
      onSaved: () => {},
    }),
  );

  const editHtml = renderWithSheetProviders(
    React.createElement(TransactionEditSheet, {
      transaction: {
        id: "tx-1",
        spentDate: "2026-12-02",
        category: "식비",
        amountVnd: "50000",
        amountKrw: "2600",
        inputCurrency: "VND",
        inputAmount: "50000",
        inputToKrw: "0.052",
        vndToKrw: "0.052",
        memo: "쌀국수",
      },
      saving: false,
      deleting: false,
      onClose: () => {},
      onSave: () => {},
      onDelete: () => {},
    }),
  );

  for (const [label, html] of [
    ["CalendarQuickAddSheet", quickAddHtml],
    ["CalendarQuickAddSheet(notification)", quickAddNotificationHtml],
    ["TransactionEditSheet", editHtml],
  ]) {
    // 1. 필드 순서: 사용금액 → 카테고리 → 소비일자 → 메모
    const amountPos = html.indexOf(">사용금액<");
    const categoryPos = html.indexOf(">카테고리<");
    const datePos = html.indexOf(">소비일자<");
    const memoPos = html.indexOf(">메모<");
    assert.ok(amountPos > 0, `${label}: 금액 섹션 라벨은 '사용금액'이어야 합니다`);
    assert.ok(categoryPos > amountPos, `${label}: 카테고리는 사용금액 다음에 와야 합니다`);
    assert.ok(datePos > categoryPos, `${label}: 소비일자는 카테고리 다음에 와야 합니다`);
    assert.ok(memoPos > datePos, `${label}: 메모는 소비일자 다음에 와야 합니다`);

    // 2. 금액 라벨 통일: KRW (KRW 환산 등 불일치 제거)
    assert.match(html, />KRW<\/span>/, `${label}: 보조 금액 라벨은 'KRW'로 통일되어야 합니다`);
    assert.doesNotMatch(html, />KRW 환산<\/span>/, `${label}: 'KRW 환산' 라벨이 남아 있지 않아야 합니다`);

    // 3. 시트 내부 입력 컨트롤에 focus-visible 링 적용 및 하드코딩 라이트 색 부재
    const inputs = html.match(/<input[^>]*>/g) ?? [];
    assert.ok(inputs.length >= 3, `${label}: 금액 2칸 + 날짜 칸이 렌더링되어야 합니다`);
    for (const inputTag of inputs) {
      assert.match(inputTag, /focus-visible:ring-2/, `${label}: 모든 input에 focus-visible 링이 있어야 합니다 (${inputTag})`);
    }
    assert.doesNotMatch(html, FORBIDDEN_LIGHT_HARDCODES, `${label}: 하드코딩 라이트 색이 남아 있지 않아야 합니다`);
  }

  // 4. 하단 2버튼 바 좌우 순서: [보조/취소/삭제(좌) | 주 실행/저장(우)]
  const quickAddLastTwo = extractFormButtons(quickAddHtml).slice(-2);
  assert.deepEqual(quickAddLastTwo, ["취소", "저장"]);

  const notificationLastTwo = extractFormButtons(quickAddNotificationHtml).slice(-2);
  assert.deepEqual(notificationLastTwo, ["알림 무시", "저장"]);

  const editLastTwo = extractFormButtons(editHtml).slice(-2);
  assert.deepEqual(editLastTwo, ["항목 삭제", "수정 저장"]);

  // 5. 소비 입력·수정 시트 모두 미저장 변경 보호(draft + 버리기 확인창 + Escape/스와이프/닫기 공통 경로)를 연결한다
  const quickAddSource = fs.readFileSync(path.join(rootDir, "components/calendar/calendar-quick-add-sheet.tsx"), "utf8");
  const editSource = fs.readFileSync(path.join(rootDir, "components/transactions/transaction-edit-sheet.tsx"), "utf8");
  for (const [label, source] of [["quickAdd", quickAddSource], ["editSheet", editSource]]) {
    assert.match(source, /onClose:\s*requestClose/, `${label}: Escape 키(useModalDialogFocus)도 requestClose를 거쳐야 합니다`);
    assert.match(source, /<BottomSheet[\s\S]*?draft=\{/, `${label}: BottomSheet에 draft 상태를 전달해야 합니다`);
    assert.match(source, /<BottomSheet[\s\S]*?onClose=\{requestClose\}/, `${label}: BottomSheet 닫기·스와이프·배경 탭이 requestClose를 거쳐야 합니다`);
    assert.match(source, /<ConfirmDialog[\s\S]*?confirmLabel="확인"[\s\S]*?defaultFocus="confirm"/, `${label}: 미저장 변경 버리기 확인창은 기본 포커스 '확인'으로 연결되어야 합니다`);
  }

  // 6. 알림 자동 분류 규칙 시트 인라인 수정 2버튼 바도 [취소(좌) | 수정 저장(우)] 순서로 통일
  const rulesSource = fs.readFileSync(path.join(rootDir, "components/database/bank-memo-rules-section.tsx"), "utf8");
  const editButtonsBlock = rulesSource.match(/<div className="grid grid-cols-2 gap-2">[\s\S]*?수정 저장[\s\S]*?<\/div>/);
  assert.ok(editButtonsBlock, "알림 규칙 인라인 수정 2버튼 바가 있어야 합니다");
  assert.ok(
    editButtonsBlock[0].indexOf("취소") < editButtonsBlock[0].indexOf("수정 저장"),
    "알림 규칙 인라인 수정 2버튼 바는 [취소(좌) | 수정 저장(우)] 순서여야 합니다",
  );
});
