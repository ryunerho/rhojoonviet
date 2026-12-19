/* eslint-disable @typescript-eslint/no-require-imports */

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const { requireProject, rootDir, runTranspiledInContext, test } = require("./harness.cjs");

const FORBIDDEN_HARDCODES =
  /(?:^|[\s"])(bg-white|bg-slate-\d+(?:\/\d+)?|text-slate-\d+|border-slate-\d+|bg-emerald-\d+|text-emerald-\d+|bg-amber-\d+|text-amber-\d+|bg-red-\d+(?:\/\d+)?|text-red-\d+|bg-yellow-\d+|text-yellow-\d+|border-yellow-\d+|disabled:bg-slate-\d+|disabled:text-slate-\d+)(?=[\s"])/;

const FORBIDDEN_TINY_TEXT = /(?:^|[\s"])text-\[(?:9|10)px\](?=[\s"])/;

function parseHexColor(hex) {
  const value = hex.trim();
  assert.match(value, /^#[0-9a-f]{6}$/i, `6자리 hex 색상이 필요합니다: ${value}`);
  return {
    r: Number.parseInt(value.slice(1, 3), 16),
    g: Number.parseInt(value.slice(3, 5), 16),
    b: Number.parseInt(value.slice(5, 7), 16),
  };
}

function relativeLuminance({ r, g, b }) {
  const [lr, lg, lb] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function contrastRatio(fgHex, bgHex) {
  const l1 = relativeLuminance(parseHexColor(fgHex));
  const l2 = relativeLuminance(parseHexColor(bgHex));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function extractCssVars(cssText) {
  const vars = {};
  const regex = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  let match;
  while ((match = regex.exec(cssText)) !== null) {
    vars[match[1]] = match[2].trim();
  }
  return vars;
}

function readLightAndDarkTokens() {
  const css = fs.readFileSync(path.join(rootDir, "app/globals.css"), "utf8");
  const lightMatch = css.match(/:root\s*\{([^}]+)\}/);
  const darkMatch = css.match(/@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*:root(?::not\(\[data-theme="light"\]\))?\s*\{([^}]+)\}/);
  assert.ok(lightMatch && darkMatch, "globals.css에 라이트·다크 :root 토큰 블록이 있어야 합니다");
  const light = extractCssVars(lightMatch[1]);
  const dark = { ...light, ...extractCssVars(darkMatch[1]) };
  return { light, dark };
}

function createMockGestures(overrides = {}) {
  const calls = [];
  return {
    calls,
    gestures: {
      lastTouchPointerUpAtRef: { current: 0 },
      clearLongPressTimer: () => calls.push(["clearLongPressTimer"]),
      clearTextSelection: () => calls.push(["clearTextSelection"]),
      clearScheduledQuickAdd: () => calls.push(["clearScheduledQuickAdd"]),
      openQuickAdd: (date) => calls.push(["openQuickAdd", date]),
      openQuickAddWithFocus: (date) => calls.push(["openQuickAddWithFocus", date]),
      handleSelectDate: (date) => calls.push(["handleSelectDate", date]),
      handleTouchDateRelease: (date, ts) => calls.push(["handleTouchDateRelease", date, ts]),
      startTouchGesture: (date, id, x, y) => calls.push(["startTouchGesture", date, id, x, y]),
      updateTouchGesture: (id, x, y) => calls.push(["updateTouchGesture", id, x, y]),
      finishTouchGesture: (id) => {
        calls.push(["finishTouchGesture", id]);
        return true;
      },
      cancelTouchGesture: (id) => calls.push(["cancelTouchGesture", id]),
      ...overrides,
    },
  };
}

function findElements(node, predicate, results = []) {
  if (!node || typeof node !== "object") return results;
  if (Array.isArray(node)) {
    for (const child of node) findElements(child, predicate, results);
    return results;
  }
  if (predicate(node)) results.push(node);
  if (node.props && node.props.children) {
    findElements(node.props.children, predicate, results);
  }
  return results;
}

test("CalendarMonthGrid: aria-pressed·단일 탭/소비 수준 aria-label·이중 부호화 뱃지·11px 이상·다크 토큰·D-004 제스처를 충족한다", () => {
  const { CalendarMonthGrid } = requireProject("components/calendar/calendar-month-grid.tsx");
  const { light, dark } = readLightAndDarkTokens();

  // 라이트·다크 모드에서 오늘 날짜와 소비 수준의 명암비를 확인한다.
  for (const [modeName, tokens] of [["light", light], ["dark", dark]]) {
    for (const [bg, fg] of [
      ["--accent", "--accent-fg"],
      ["--success-bg", "--success-fg"],
      ["--warning-bg", "--warning-fg"],
      ["--danger-bg", "--danger-fg"],
    ]) {
      const ratio = contrastRatio(tokens[fg], tokens[bg]);
      assert.ok(
        ratio >= 4.5,
        `${modeName} ${fg}/${bg} 명암비(${ratio.toFixed(2)})가 4.5:1 이상이어야 합니다`,
      );
    }
  }

  const days = [
    { date: "2026-10-31", dayNumber: 31, isCurrentMonth: false, isToday: false },
    { date: "2026-11-01", dayNumber: 1, isCurrentMonth: true, isToday: true }, // low
    { date: "2026-11-02", dayNumber: 2, isCurrentMonth: true, isToday: false }, // normal
    { date: "2026-11-03", dayNumber: 3, isCurrentMonth: true, isToday: false }, // high
    { date: "2026-11-04", dayNumber: 4, isCurrentMonth: true, isToday: false }, // neutral (housing only)
    { date: "2026-11-05", dayNumber: 5, isCurrentMonth: true, isToday: false }, // empty
    { date: "2026-11-06", dayNumber: 6, isCurrentMonth: true, isToday: false }, // empty
  ];

  // 평균 = (50,000 + 100,000 + 150,000) / 3 = 100,000 -> low(50k), normal(100k), high(150k)
  const dailyTotals = {
    "2026-10-31": { count: 1, total: "80000", colorBasisTotal: "80000" },
    "2026-11-01": { count: 1, total: "50000", colorBasisTotal: "50000" },
    "2026-11-02": { count: 1, total: "100000", colorBasisTotal: "100000" },
    "2026-11-03": { count: 1, total: "150000", colorBasisTotal: "150000" },
    "2026-11-04": { count: 1, total: "500000", colorBasisTotal: "0" },
  };
  const dailyAverageBasis = { total: "300000", dateCount: 3 };
  const { calls, gestures } = createMockGestures();

  const props = {
    days,
    dailyTotals,
    currency: "VND",
    selectedDate: "2026-11-02",
    dailyAverageBasis,
    gestures,
  };

  const html = renderToStaticMarkup(React.createElement(CalendarMonthGrid, props));

  // 1. 하드코딩 라이트 색상 및 9px 폰트 제거 (달력 셀 금액 뱃지만 7열 PWA 잘림 방지를 위해 10px 허용)
  assert.doesNotMatch(html, FORBIDDEN_HARDCODES, "CalendarMonthGrid에 하드코딩 라이트 색상이 남아있으면 안 됩니다");
  assert.doesNotMatch(html, /(?:^|[\s"])text-\[9px\](?=[\s"])/, "CalendarMonthGrid에 9px 폰트가 없어야 합니다");

  // 2. aria-pressed 및 단일 탭 동작·일별 소비 수준 aria-label 검증
  const tree = CalendarMonthGrid(props);
  const buttons = findElements(tree, (node) => node.type === "button");
  assert.equal(buttons.length, days.length);

  const byDate = Object.fromEntries(buttons.map((btn, i) => [days[i].date, btn]));

  assert.equal(byDate["2026-11-02"].props["aria-pressed"], true);
  assert.equal(byDate["2026-11-01"].props["aria-pressed"], false);
  assert.equal(byDate["2026-11-05"].props["aria-pressed"], false);

  for (const btn of buttons) {
    const label = btn.props["aria-label"];
    assert.match(label, /날짜 선택/, `aria-label이 단일 탭 동작(날짜 선택)을 안내해야 합니다: ${label}`);
    assert.doesNotMatch(label, /소비 입력 열기/, `aria-label에 잘못된 '소비 입력 열기' 안내가 없어야 합니다: ${label}`);
    assert.match(btn.props.className, /focus-visible:/, "날짜 셀에 focus-visible 링이 있어야 합니다");
  }

  assert.match(byDate["2026-11-01"].props["aria-label"], /평균 대비 낮음/);
  assert.match(byDate["2026-11-02"].props["aria-label"], /평균 대비 보통/);
  assert.match(byDate["2026-11-03"].props["aria-label"], /평균 대비 높음/);
  assert.doesNotMatch(byDate["2026-11-04"].props["aria-label"], /평균 대비/);
  assert.doesNotMatch(byDate["2026-11-05"].props["aria-label"], /평균 대비/);

  // 3. 소비 수준 뱃지 시맨틱 토큰 + 색상 외 시각 지표 + 스크린 리더 이중 부호화 + tabular-nums + 11px+
  const lowBadge = findElements(byDate["2026-11-01"], (n) => n.props && n.props["data-amount-tone"] === "low")[0];
  const normalBadge = findElements(byDate["2026-11-02"], (n) => n.props && n.props["data-amount-tone"] === "normal")[0];
  const highBadge = findElements(byDate["2026-11-03"], (n) => n.props && n.props["data-amount-tone"] === "high")[0];
  assert.ok(lowBadge && normalBadge && highBadge, "low/normal/high 뱃지에 data-amount-tone이 있어야 합니다");

  assert.match(lowBadge.props.className, /bg-\[var\(--success-bg\)\]/);
  assert.match(lowBadge.props.className, /text-\[var\(--success-fg\)\]/);
  assert.match(normalBadge.props.className, /bg-\[var\(--warning-bg\)\]/);
  assert.match(normalBadge.props.className, /text-\[var\(--warning-fg\)\]/);
  assert.match(highBadge.props.className, /bg-\[var\(--danger-bg\)\]/);
  assert.match(highBadge.props.className, /text-\[var\(--danger-fg\)\]/);

  for (const [badge, expectedLabel] of [
    [lowBadge, "평균 대비 낮음"],
    [normalBadge, "평균 대비 보통"],
    [highBadge, "평균 대비 높음"],
  ]) {
    assert.match(badge.props.className, /\btext-\[10px\]|\btext-\[11px\]|\btext-xs\b/, "일별 금액은 10px 이상이어야 합니다");
    assert.match(badge.props.className, /\btabular-nums\b/, "일별 금액은 tabular-nums를 사용해야 합니다");
    assert.doesNotMatch(badge.props.className, /\bborder-dashed\b/, "일별 금액 테두리는 실선이어야 합니다");
    const badgeHtml = renderToStaticMarkup(badge);
    assert.match(badgeHtml, new RegExp(`class="sr-only"[^>]*>[^<]*${expectedLabel}`), `스크린 리더 텍스트 이중 부호화 필요: ${expectedLabel}`);
    assert.doesNotMatch(badgeHtml, /[↓•↑]/, "달력 셀 금액 잘림 방지를 위해 ↓/•/↑ 기호를 표시하지 않아야 합니다");
  }

  // 오늘은 숫자 행만 강조하고, 선택한 날짜와 구분한다.
  const today = byDate["2026-11-01"];
  assert.equal(today.props["aria-current"], "date");
  assert.match(today.props["aria-label"], /오늘/);
  assert.equal(byDate["2026-11-02"].props["aria-current"], undefined);
  const todayNumber = today.props.children[0];
  assert.equal(todayNumber.props.children, 1);
  assert.match(todayNumber.props.className, /text-\[0\.8125rem\]/);
  assert.match(todayNumber.props.className, /\bw-full\b/);
  assert.match(todayNumber.props.className, /bg-\[var\(--accent\)\]/);
  assert.match(todayNumber.props.className, /text-\[var\(--accent-fg\)\]/);
  assert.doesNotMatch(todayNumber.props.className, /rounded-full/);
  assert.match(tree.props.children[0].props.className, /\btext-xs\b/);

  // 4. 기존 더블탭·더블클릭·롱프레스(D-004) 제스처 유지 확인
  const cell = byDate["2026-11-03"];
  cell.props.onClick({ timeStamp: 1000 });
  assert.deepEqual(calls[calls.length - 1], ["handleSelectDate", "2026-11-03"]);

  cell.props.onDoubleClick({ preventDefault: () => {} });
  assert.deepEqual(calls[calls.length - 1], ["openQuickAddWithFocus", "2026-11-03"]);

  cell.props.onPointerDown({ pointerType: "touch", pointerId: 1, clientX: 10, clientY: 20 });
  assert.deepEqual(calls[calls.length - 1], ["startTouchGesture", "2026-11-03", 1, 10, 20]);

  cell.props.onPointerUp({ pointerType: "touch", pointerId: 1, timeStamp: 1200 });
  assert.deepEqual(calls[calls.length - 1], ["handleTouchDateRelease", "2026-11-03", 1200]);
});

test("CalendarDayDetail: tabular-nums·시맨틱 다크 토큰·focus-visible 링을 충족하고 별도 '+ 소비 입력' 버튼을 두지 않는다", () => {
  const { CalendarDayDetail } = requireProject("components/calendar/calendar-day-detail.tsx");
  const editCalls = [];
  const sampleTx = {
    id: "tx-1",
    spentDate: "2026-11-04",
    category: "식비",
    memo: "분짜",
    amountVnd: "65000",
    amountKrw: "3575",
    vndToKrw: "0.055",
    inputCurrency: "VND",
    inputAmount: "65000",
  };
  const baseProps = {
    selectedDate: "2026-11-04",
    loading: false,
    selectedTransactions: [sampleTx],
    selectedTotal: "65000",
    secondaryCurrency: "KRW",
    selectedSecondaryTotal: "3575",
    currency: "VND",
    ratesToKrw: { VND: "0.055", KRW: "1" },
    transactionEdit: { openEdit: (tx) => editCalls.push(tx) },
  };

  // 1. 거래 기록이 있는 날짜 상세
  const filledHtml = renderToStaticMarkup(React.createElement(CalendarDayDetail, baseProps));
  assert.doesNotMatch(filledHtml, FORBIDDEN_HARDCODES, "CalendarDayDetail(내역 있음)에 하드코딩 라이트 색상이 없어야 합니다");
  assert.doesNotMatch(filledHtml, FORBIDDEN_TINY_TEXT);
  assert.match(filledHtml, /bg-\[var\(--surface\)\]/);
  assert.doesNotMatch(filledHtml, /소비 입력/);

  const filledTree = CalendarDayDetail(baseProps);
  const dayTotalEl = findElements(filledTree, (n) => n.props && n.props["data-selected-day-total"])[0];
  assert.ok(dayTotalEl, "선택 날짜 합계 요소가 있어야 합니다");
  assert.match(dayTotalEl.props.className, /\btabular-nums\b/);

  const txButtons = findElements(
    filledTree,
    (n) => n.type === "button" && renderToStaticMarkup(n).includes("65,000 VND"),
  );
  assert.equal(txButtons.length, 1);
  assert.match(txButtons[0].props.className, /focus-visible:/);
  const rowHtml = renderToStaticMarkup(txButtons[0]);
  assert.match(rowHtml, /text-right tabular-nums/);
  assert.match(rowHtml, /text-sm font-semibold[^>]*>65,000 VND<\/span><span[^>]*text-xs[^>]*>3,575 KRW<\/span>/);
  txButtons[0].props.onClick();
  assert.equal(editCalls.length, 1);
  assert.equal(editCalls[0].id, "tx-1");

  const krwProps = { ...baseProps, currency: "KRW", selectedTotal: "3575" };
  const reversed = renderToStaticMarkup(React.createElement(CalendarDayDetail, {
    ...krwProps, secondaryCurrency: "VND", selectedSecondaryTotal: "65000",
  }));
  assert.match(reversed, /3,575 KRW<\/span><span[^>]*>65,000 VND<\/span>/);

  const krwOnly = renderToStaticMarkup(React.createElement(CalendarDayDetail, {
    ...krwProps, secondaryCurrency: null, selectedSecondaryTotal: null,
  }));
  assert.doesNotMatch(krwOnly, /VND/);
  assert.equal(krwOnly.match(/3,575 KRW/g)?.length, 2, "합계와 거래에 KRW가 한 번씩만 표시되어야 합니다");

  // 2. 선택 날짜의 거래 기록 빈 상태
  const emptyProps = {
    ...baseProps,
    selectedTransactions: [],
    selectedTotal: "0",
    selectedSecondaryTotal: "0",
  };
  const emptyHtml = renderToStaticMarkup(React.createElement(CalendarDayDetail, emptyProps));
  assert.doesNotMatch(emptyHtml, FORBIDDEN_HARDCODES, "CalendarDayDetail(빈 상태)에 하드코딩 라이트 색상이 없어야 합니다");
  assert.doesNotMatch(emptyHtml, /소비 입력/);

  // 3. 선택 날짜가 없을 때도 '+ 소비 입력' 버튼이 나오지 않는다
  const noDateTree = CalendarDayDetail({ ...emptyProps, selectedDate: null });
  const noDateAddButtons = findElements(
    noDateTree,
    (n) => n.type === "button" && renderToStaticMarkup(n).includes("소비 입력"),
  );
  assert.equal(noDateAddButtons.length, 0);
});

test("CalendarBankNotificationList: 분류 대기 금액 tabular-nums·시맨틱 다크 토큰·focus-visible 링을 충족한다", () => {
  const { CalendarBankNotificationList } = requireProject(
    "components/calendar/calendar-bank-notification-list.tsx",
  );
  const notifications = [
    {
      id: "bn-1",
      kind: "account_withdrawal",
      amountVnd: "100000",
      spentDate: "2026-11-04",
      memo: "집세",
      category: "주거",
      receivedAt: "2026-11-04T01:00:00Z",
      rawText: "출금 100,000",
    },
    {
      id: "bn-2",
      kind: "card_payment",
      amountVnd: "45000",
      spentDate: "2026-11-04",
      memo: "커피",
      category: null,
      receivedAt: "2026-11-04T02:00:00Z",
      rawText: "결제 45,000",
    },
    {
      id: "bn-3",
      kind: "card_payment",
      amountVnd: "22000",
      spentDate: "2026-11-04",
      memo: "편의점",
      category: null,
      receivedAt: "2026-11-04T03:00:00Z",
      rawText: "결제 22,000",
    },
    {
      id: "bn-4",
      kind: "card_payment",
      amountVnd: "15000",
      spentDate: "2026-11-04",
      memo: "간식",
      category: null,
      receivedAt: "2026-11-04T04:00:00Z",
      rawText: "결제 15,000",
    },
  ];
  const props = {
    bankNotifications: {
      notifications,
      error: "일시적으로 새로고침하지 못했습니다.",
      remove: () => {},
      reload: async () => {},
      dismiss: async () => "dismissed",
    },
    quickRegister: {
      registeringId: null,
      register: async () => {},
    },
    showAllBankNotifications: false,
    setShowAllBankNotifications: () => {},
    openBankNotification: () => {},
  };

  const html = renderToStaticMarkup(React.createElement(CalendarBankNotificationList, props));
  assert.doesNotMatch(html, FORBIDDEN_HARDCODES, "CalendarBankNotificationList에 하드코딩 라이트 색상이 없어야 합니다");
  assert.doesNotMatch(html, FORBIDDEN_TINY_TEXT);
  assert.match(html, /bg-\[var\(--surface\)\]/);
  assert.match(html, /bg-\[var\(--surface-subtle\)\]/);
  assert.match(html, /tabular-nums[^>]*>100,000 VND/);
  assert.match(html, /tabular-nums[^>]*>45,000 VND/);
  assert.match(html, /tabular-nums[^>]*>4건/);

  const tree = CalendarBankNotificationList(props);
  const buttons = findElements(tree, (n) => n.type === "button");
  assert.ok(buttons.length >= 5, "행 버튼·바로 등록 버튼·모두 보기 버튼이 렌더링되어야 합니다");
  for (const btn of buttons) {
    assert.match(btn.props.className, /focus-visible:/, "분류 대기 버튼 모두 focus-visible 링이 있어야 합니다");
  }
});

test("CalendarView: 월 헤더 연·월 중복 제거·사용자 친화 문구·tabular-nums·제스처로 소비 입력 시트 오픈·시맨틱 토큰을 충족한다", () => {
  const { CalendarMonthGrid } = requireProject("components/calendar/calendar-month-grid.tsx");
  const { CalendarDayDetail } = requireProject("components/calendar/calendar-day-detail.tsx");
  const { CalendarBankNotificationList } = requireProject("components/calendar/calendar-bank-notification-list.tsx");
  const { CurrencyToggle } = requireProject("components/ui/currency-toggle.tsx");
  const { MonthNav } = requireProject("components/ui/month-nav.tsx");
  const { StatusMessage } = requireProject("components/ui/status-message.tsx");
  const dateLib = requireProject("lib/calendar/date.ts");
  const txLib = requireProject("lib/calendar/transactions.ts");
  const bankPendingLib = requireProject("lib/bank-notification/pending.ts");
  const { MonthlySpendingSummary } = requireProject("components/transactions/monthly-spending-summary.tsx");

  const QuickAddSheetStub = (sheetProps) =>
    React.createElement("div", {
      "data-quick-add-sheet-stub": "true",
      "data-initial-date": sheetProps.initialDate,
    });

  const hooks = [];
  let hookIndex = 0;
  const reactStub = {
    useState: (initial) => {
      const slot = hookIndex++;
      if (!(slot in hooks)) {
        hooks[slot] = typeof initial === "function" ? initial() : initial;
      }
      const setState = (next) => {
        hooks[slot] = typeof next === "function" ? next(hooks[slot]) : next;
      };
      return [hooks[slot], setState];
    },
    useMemo: (factory) => factory(),
    useEffect: () => {},
  };

  const todayValue = dateLib.getTodayDateValue();
  const sampleTx = {
    id: "tx-view-1",
    spentDate: todayValue,
    category: "식비",
    memo: "점심",
    amountVnd: "120000",
    amountKrw: "6600",
    vndToKrw: "0.055",
    inputCurrency: "VND",
    inputAmount: "120000",
  };

  const query = { hasData: false, supabaseConfigured: false, transactions: [sampleTx], error: "일시적 조회 오류" };
  const context = vm.createContext({
    exports: {},
    window: { setTimeout: () => 1, clearTimeout: () => {} },
    document: { visibilityState: "visible", addEventListener: () => {}, removeEventListener: () => {} },
    require: (request) => {
      if (request === "react") return reactStub;
      if (request === "react/jsx-runtime") return require(request);
      if (request === "@/components/calendar/calendar-month-grid") return { CalendarMonthGrid };
      if (request === "@/components/calendar/calendar-day-detail") return { CalendarDayDetail };
      if (request === "@/components/calendar/calendar-bank-notification-list") return { CalendarBankNotificationList };
      if (request === "@/components/transactions/monthly-spending-summary") return { MonthlySpendingSummary };
      if (request === "@/components/calendar/calendar-quick-add-sheet") {
        return { CalendarQuickAddSheet: QuickAddSheetStub };
      }
      if (request === "@/components/calendar/use-calendar-day-gestures") {
        return {
          useCalendarDayGestures: ({ setSelectedDate, setEditMessage, setQuickAddAutoFocus, setQuickAddDate }) => ({
            lastTouchPointerUpAtRef: { current: 0 },
            clearLongPressTimer: () => {},
            clearTextSelection: () => {},
            clearScheduledQuickAdd: () => {},
            openQuickAdd: (date, autoFocus = true) => {
              setSelectedDate(date);
              setEditMessage("");
              setQuickAddAutoFocus(autoFocus);
              setQuickAddDate(date);
            },
            openQuickAddWithFocus: (date) => {
              setSelectedDate(date);
              setQuickAddDate(date);
            },
            handleSelectDate: (date) => setSelectedDate(date),
            handleTouchDateRelease: () => {},
            startTouchGesture: () => {},
            updateTouchGesture: () => {},
            finishTouchGesture: () => true,
            cancelTouchGesture: () => {},
          }),
        };
      }
      if (request === "@/components/calendar/use-bank-notifications") {
        return {
          useBankNotifications: () => ({
            notifications: [],
            error: "",
            remove: () => {},
            reload: async () => {},
            dismiss: async () => "dismissed",
          }),
        };
      }
      if (request === "@/components/calendar/use-bank-notification-quick-register") {
        return {
          useBankNotificationQuickRegister: () => ({ registeringId: null, register: async () => {} }),
        };
      }
      if (request === "@/components/transactions/transaction-save-complete-popup") {
        return { saveCompletePopupProps: () => ({}), TransactionSaveCompletePopup: () => null };
      }
      if (request === "@/components/transactions/transaction-edit-sheet") {
        return { TransactionEditSheet: () => null };
      }
      if (request === "@/components/transactions/use-transaction-edit") {
        return {
          useTransactionEdit: () => ({
            editingTransaction: null,
            saving: false,
            deleting: false,
            openEdit: () => {},
            closeEdit: () => {},
            saveEdit: async () => {},
            deleteEdit: async () => {},
          }),
        };
      }
      if (request === "@/components/transactions/use-monthly-transactions") {
        return {
          useMonthlyTransactions: () => ({
            loading: false,
            ...query,
            reload: async () => {},
          }),
        };
      }
      if (request === "@/components/settings/app-settings-provider") {
        return {
          useAppSettings: () => ({
            selectedCurrency: "VND",
            selectedCurrencyVersion: 1,
            ratesToKrw: { VND: "0.055", KRW: "1" },
          }),
        };
      }
      if (request === "@/components/ui/currency-toggle") return { CurrencyToggle };
      if (request === "@/components/ui/month-nav") return { MonthNav };
      if (request === "@/components/ui/status-message") return { StatusMessage };
      if (request === "@/lib/calendar/date") return dateLib;
      if (request === "@/lib/calendar/transactions") return txLib;
      if (request === "@/lib/bank-notification/pending") return bankPendingLib;
      throw new Error(`Unexpected CalendarView import: ${request}`);
    },
  });

  runTranspiledInContext("components/calendar/calendar-view.tsx", context, { jsx: true });

  const renderView = () => {
    hookIndex = 0;
    return context.exports.CalendarView();
  };

  const tree = renderView();
  const html = renderToStaticMarkup(tree);
  const currentMonthLabel = dateLib.getMonthLabel(dateLib.getCurrentMonthValue());

  // 1. MonthNav 유지 및 헤더 연·월 중복 제거
  assert.match(html, /type="month"/, "MonthNav가 유지되어야 합니다");
  assert.doesNotMatch(
    html,
    new RegExp(`${currentMonthLabel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*총 소비`),
    "월 헤더 부제에 연·월이 중복 표시되면 안 됩니다",
  );

  assert.match(html, />총 소비<\/p>/);
  assert.doesNotMatch(html, /월 총 소비|data-analytics-comparison/);

  // 2. 월 총액·보조 통화 합계 tabular-nums
  assert.match(html, /tabular-nums[^>]*>120,000 VND/);
  assert.match(html, /data-month-secondary-total[^>]*class="[^"]*tabular-nums[^"]*"[^>]*>6,600 KRW/);

  // 3. 환경변수 문구 제거 및 사용자 친화 안내 문구
  assert.doesNotMatch(html, /Supabase|환경변수/, "내부 구현 용어(Supabase 환경변수)가 노출되면 안 됩니다");

  // 4. 하드코딩 라이트 색상 및 9px 폰트 제거 (달력 셀 금액 뱃지만 10px 허용)
  assert.doesNotMatch(html, FORBIDDEN_HARDCODES, "CalendarView 전체에 하드코딩 라이트 색상이 없어야 합니다");
  assert.doesNotMatch(html, /(?:^|[\s"])text-\[9px\](?=[\s"])/);

  // 5. 달력 셀 더블클릭(D-004)으로 선택 날짜의 소비 입력 시트가 열린다
  const gridEl = findElements(tree, (n) => n.type === CalendarMonthGrid)[0];
  assert.ok(gridEl, "CalendarMonthGrid가 렌더링되어야 합니다");
  gridEl.props.gestures.openQuickAddWithFocus(todayValue);

  const reopenedTree = renderView();
  const sheet = findElements(reopenedTree, (n) => n.type === QuickAddSheetStub)[0];
  assert.ok(sheet, "날짜 셀 제스처 후 CalendarQuickAddSheet가 열려야 합니다");
  assert.equal(sheet.props.initialDate, todayValue);

  findElements(tree, (n) => n.type === MonthNav)[0].props.setMonth("2026-10");
  Object.assign(query, {
    hasData: true, supabaseConfigured: true, error: "",
    transactions: [
      { ...sampleTx, spentDate: "2026-10-01", inputAmount: "3100000", amountVnd: "3100000", amountKrw: "161200" },
      { ...sampleTx, id: "rent", spentDate: "2026-10-01", category: "주거", inputAmount: "31000000", amountVnd: "31000000", amountKrw: "1612000" },
    ],
  });
  const summary = () => renderToStaticMarkup(findElements(renderView(), (n) => n.type === MonthlySpendingSummary)[0]);
  assert.match(summary(), />총 소비<\/p><p data-analytics-comparison[^>]*>100,000 VND \/ 5,200 KRW<\/p>.*>34,100,000 VND<.*>1,773,200 KRW<.*>VND<\/button>/);
  findElements(renderView(), (n) => n.type === CurrencyToggle)[0].props.onChange("KRW");
  assert.match(summary(), /data-analytics-comparison[^>]*>5,200 KRW \/ 100,000 VND<\/p>/);
});
