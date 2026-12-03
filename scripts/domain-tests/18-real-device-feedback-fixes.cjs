/* eslint-disable @typescript-eslint/no-require-imports */

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const { requireProject, rootDir, runTranspiledInContext, test } = require("./harness.cjs");

function renderAppShellWithMode(refreshMode) {
  const exportsObj = {};
  const context = vm.createContext({
    exports: exportsObj,
    module: { exports: exportsObj },
    require: (request) => {
      if (request === "react") {
        return {
          ...React,
          Activity: ({ children }) => React.createElement(React.Fragment, null, children),
        };
      }
      if (request === "@/components/layout/use-pull-refresh-mode") {
        return { usePullRefreshMode: () => refreshMode };
      }
      if (request === "@/components/settings/app-settings-provider") {
        return { AppSettingsProvider: ({ children }) => React.createElement(React.Fragment, null, children) };
      }
      if (request === "@/components/layout/pull-to-refresh") {
        return { PullToRefresh: () => null };
      }
      if (request === "@/components/pwa/pwa-status-banner") {
        return { PwaStatusBanner: () => null };
      }
      if (request === "@/components/tabs/bottom-tab-nav") {
        return { BottomTabNav: () => React.createElement("nav", { "data-bottom-nav": "true" }) };
      }
      if (request === "@/components/calendar/calendar-view") {
        return { CalendarView: () => React.createElement("div", { "data-tab-view": "calendar" }) };
      }
      if (request === "@/components/analytics/analytics-view") {
        return { AnalyticsView: () => null };
      }
      if (request === "@/components/forms/exchange-calculator") {
        return { ExchangeCalculator: () => null };
      }
      if (request === "@/components/electric/electric-view") {
        return { ElectricView: () => null };
      }
      if (request === "@/components/database/database-view") {
        return { DatabaseView: () => null };
      }
      if (request.startsWith("@/")) {
        return requireProject(request.slice(2));
      }
      return require(request);
    },
  });

  runTranspiledInContext("components/layout/app-shell.tsx", context, { jsx: true });
  return renderToStaticMarkup(React.createElement(context.module.exports.AppShell));
}

test("심 1: iOS PWA 상단 Dynamic Island 걸림·블러 방지를 위해 viewportFit cover와 PWA 전용 비스크롤 상단 안전 영역 가드를 제공한다", () => {
  const layoutSource = fs.readFileSync(path.join(rootDir, "app/layout.tsx"), "utf8");
  assert.match(layoutSource, /viewportFit:\s*"cover"/, "app/layout.tsx viewport에 viewportFit: \"cover\"가 있어야 한다");

  const css = fs.readFileSync(path.join(rootDir, "app/globals.css"), "utf8");
  assert.match(css, /\.pwa-top-safe-guard\b/, "app/globals.css에 .pwa-top-safe-guard 스타일이 있어야 한다");
  assert.match(css, /env\(safe-area-inset-top/, "상단 안전 영역 가드가 env(safe-area-inset-top)를 사용해야 한다");
  assert.match(css, /@media\s*\(display-mode:\s*standalone\)/, "standalone PWA 전용 최소 상단 여백 fallback이 있어야 한다");

  // PWA(custom) 모드: 스크롤 영역([data-app-scroller]) 앞에 고정 상단 안전 영역 가드가 렌더링된다.
  const pwaHtml = renderAppShellWithMode("custom");
  const guardIndex = pwaHtml.indexOf("data-pwa-top-guard");
  const scrollerIndex = pwaHtml.indexOf("data-app-scroller");
  assert.ok(guardIndex > 0, "PWA 모드에서는 data-pwa-top-guard가 렌더링되어야 한다");
  assert.ok(scrollerIndex > guardIndex, "상단 가드는 스크롤 영역([data-app-scroller]) 위에 위치해야 한다");
  assert.match(pwaHtml, /pwa-top-safe-guard/);
  assert.match(pwaHtml, /sm:hidden/);

  // Safari(native-safari) 모드: 기존 브라우저 상단 처리와 충돌하지 않게 가드를 렌더링하지 않는다.
  const safariHtml = renderAppShellWithMode("native-safari");
  assert.doesNotMatch(safariHtml, /data-pwa-top-guard/, "native-safari 모드에서는 PWA 상단 가드를 렌더링하지 않아야 한다");
});

function createPopupHookHarness() {
  const timers = new Map();
  let nextTimerId = 1;
  const clearedIds = [];
  const refs = [];
  const effects = [];
  let refCursor = 0;
  let effectCursor = 0;

  const fakeWindow = {
    setTimeout: (fn, delay) => {
      const id = nextTimerId++;
      timers.set(id, { fn, delay });
      return id;
    },
    clearTimeout: (id) => {
      clearedIds.push(id);
      timers.delete(id);
    },
  };

  const exportsObj = {};
  const context = vm.createContext({
    exports: exportsObj,
    module: { exports: exportsObj },
    window: fakeWindow,
    require: (request) => {
      if (request === "react") {
        return {
          ...React,
          useRef: (initial) => {
            const index = refCursor++;
            if (!(index in refs)) refs[index] = { current: initial };
            return refs[index];
          },
          useEffect: (callback, deps) => {
            const index = effectCursor++;
            const prev = effects[index];
            const changed = !prev
              || !deps
              || !prev.deps
              || deps.length !== prev.deps.length
              || deps.some((dep, i) => !Object.is(dep, prev.deps[i]));
            if (changed) {
              if (prev?.cleanup) prev.cleanup();
              const cleanup = callback();
              effects[index] = { deps, cleanup: typeof cleanup === "function" ? cleanup : null };
            }
          },
        };
      }
      if (request.startsWith("@/")) return requireProject(request.slice(2));
      return require(request);
    },
  });

  runTranspiledInContext("components/transactions/transaction-save-complete-popup.tsx", context, { jsx: true });

  return {
    Popup: context.module.exports.TransactionSaveCompletePopup,
    timers,
    clearedIds,
    render(props) {
      refCursor = 0;
      effectCursor = 0;
      return context.module.exports.TransactionSaveCompletePopup(props);
    },
    unmount() {
      for (const entry of effects) {
        if (entry?.cleanup) {
          entry.cleanup();
          entry.cleanup = null;
        }
      }
    },
  };
}

test("심 2: 완료 배너는 기본 1.8초 후 자동으로 닫히고 리렌더·언마운트 시 타이머를 안전하게 유지·정리한다", () => {
  const harness = createPopupHookHarness();
  let firstClosed = 0;
  let secondClosed = 0;

  // 1) 마운트 시 1800ms 타이머 1개 등록
  harness.render({
    title: "저장 완료",
    description: "소비 내역이 기록되었습니다.",
    onClose: () => { firstClosed += 1; },
  });
  assert.equal(harness.timers.size, 1, "기본 마운트 시 자동 닫힘 타이머가 1개 등록되어야 한다");
  const [firstId, firstTimer] = [...harness.timers.entries()][0];
  assert.equal(firstTimer.delay, 1800, "기본 자동 닫힘 시간은 1800ms여야 한다");

  // 2) 부모 리렌더로 새 onClose 함수가 와도 타이머가 리셋되지 않고, 만료 시 최신 onClose 호출
  harness.render({
    title: "저장 완료",
    description: "소비 내역이 기록되었습니다.",
    onClose: () => { secondClosed += 1; },
  });
  assert.equal(harness.clearedIds.length, 0, "onClose 함수 참조 변경만으로 타이머가 초기화되면 안 된다");
  assert.equal(harness.timers.size, 1);
  firstTimer.fn();
  assert.equal(firstClosed, 0);
  assert.equal(secondClosed, 1, "타이머 만료 시 최신 onClose가 1회 호출되어야 한다");

  // 3) 언마운트 시 타이머 정리
  const unmountHarness = createPopupHookHarness();
  let closedAfterUnmount = 0;
  unmountHarness.render({
    title: "수정 완료",
    description: "계량기 수치가 수정되었습니다.",
    onClose: () => { closedAfterUnmount += 1; },
  });
  assert.equal(unmountHarness.timers.size, 1);
  const [unmountTimerId] = [...unmountHarness.timers.keys()];
  unmountHarness.unmount();
  assert.deepEqual(unmountHarness.clearedIds, [unmountTimerId], "언마운트 시 등록된 타이머를 clearTimeout 해야 한다");
  assert.equal(unmountHarness.timers.size, 0);
  assert.equal(closedAfterUnmount, 0);
  assert.equal(firstId, 1);

  // 4) autoCloseMs={null}이면 타이머 미등록
  const manualHarness = createPopupHookHarness();
  manualHarness.render({
    title: "삭제 완료",
    description: "소비 내역이 삭제되었습니다.",
    autoCloseMs: null,
    onClose: () => {},
  });
  assert.equal(manualHarness.timers.size, 0, "autoCloseMs가 null이면 자동 닫힘 타이머를 등록하지 않아야 한다");
});

test("심 3: 달력 탭에서 소비 입력 버튼·기호·녹색 점선을 제거하고 금액 잘림 및 바텀 시트 포커스 테두리 잘림을 해소한다", () => {
  const { CalendarDayDetail } = requireProject("components/calendar/calendar-day-detail.tsx");
  const { CalendarMonthGrid } = requireProject("components/calendar/calendar-month-grid.tsx");

  const emptyDetailHtml = renderToStaticMarkup(
    React.createElement(CalendarDayDetail, {
      selectedDate: "2026-12-03",
      loading: false,
      selectedTransactions: [],
      selectedTotal: "0",
      secondaryCurrency: "KRW",
      selectedSecondaryTotal: "0",
      currency: "VND",
      ratesToKrw: { VND: "0.0056" },
      transactionEdit: { openEdit: () => {} },
    }),
  );
  assert.doesNotMatch(emptyDetailHtml, /\+\s*소비 입력/, "달력 상세 빈 상태에 '+ 소비 입력' 버튼이 없어야 한다");
  assert.doesNotMatch(emptyDetailHtml, /data-day-detail-(?:empty-)?quick-add/);

  const populatedDetailHtml = renderToStaticMarkup(
    React.createElement(CalendarDayDetail, {
      selectedDate: "2026-12-03",
      loading: false,
      selectedTransactions: [
        {
          id: "tx-1",
          spentDate: "2026-12-03",
          category: "식비",
          amountVnd: "150000",
          amountKrw: "840",
          inputCurrency: "VND",
          inputAmount: "150000",
          vndToKrw: "0.0056",
          exchangeRateStatus: "정상",
          memo: "점심",
          createdAt: "2026-12-03T05:00:00.000Z",
          updatedAt: "2026-12-03T05:00:00.000Z",
        },
      ],
      selectedTotal: "150000",
      secondaryCurrency: "KRW",
      selectedSecondaryTotal: "840",
      currency: "VND",
      ratesToKrw: { VND: "0.0056" },
      transactionEdit: { openEdit: () => {} },
    }),
  );
  assert.doesNotMatch(populatedDetailHtml, /\+\s*소비 입력/, "달력 상세 헤더에 '+ 소비 입력' 버튼이 없어야 한다");

  const days = [
    { date: "2026-12-01", dayNumber: 1, isCurrentMonth: true, isToday: false },
    { date: "2026-12-02", dayNumber: 2, isCurrentMonth: true, isToday: false },
    { date: "2026-12-03", dayNumber: 3, isCurrentMonth: true, isToday: true },
  ];
  const gridHtml = renderToStaticMarkup(
    React.createElement(CalendarMonthGrid, {
      days,
      dailyTotals: {
        "2026-12-01": { count: 1, total: "100000", colorBasisTotal: "100000" },
        "2026-12-02": { count: 1, total: "500000", colorBasisTotal: "500000" },
        "2026-12-03": { count: 1, total: "12500000", colorBasisTotal: "12500000" },
      },
      currency: "VND",
      selectedDate: "2026-12-03",
      dailyAverageBasis: { total: "1500000", dateCount: 3 },
      gestures: {
        lastTouchPointerUpAtRef: { current: 0 },
        clearLongPressTimer: () => {},
        clearTextSelection: () => {},
        openQuickAddWithFocus: () => {},
        handleSelectDate: () => {},
        handleTouchDateRelease: () => {},
        startTouchGesture: () => {},
        updateTouchGesture: () => {},
        finishTouchGesture: () => true,
        cancelTouchGesture: () => {},
      },
    }),
  );

  // 기호(↓/•/↑) 및 녹색 점선(border-dashed) 제거, 실선·sr-only·컴팩트 크기 유지
  assert.doesNotMatch(gridHtml, /[↓•↑]/, "달력 일별 금액 뱃지에 ↓/•/↑ 기호가 없어야 한다");
  assert.doesNotMatch(gridHtml, /\bborder-dashed\b/, "녹색(low) 일별 금액 뱃지는 점선이 아니라 실선이어야 한다");
  assert.match(gridHtml, /data-amount-tone="low"[^>]*\bborder\b/, "low 뱃지에도 실선 border가 있어야 한다");
  assert.match(gridHtml, /평균 대비 낮음/);
  assert.match(gridHtml, /12,500k/);
  assert.match(gridHtml, /text-\[10px\]/, "달력 셀 금액은 PWA에서 잘리지 않도록 10px로 표시되어야 한다");
  assert.match(gridHtml, /\bpx-0\.5\b/, "달력 셀은 금액 폭 확보를 위해 좁은 좌우 패딩(px-0.5)을 사용해야 한다");

  // 바텀 시트 스크롤 영역 3곳의 포커스 링 클리핑 방지 패딩 + 입력칸 appearance-none 통일
  for (const relPath of [
    "components/calendar/calendar-quick-add-sheet.tsx",
    "components/transactions/transaction-edit-sheet.tsx",
    "components/database/bank-memo-rules-section.tsx",
  ]) {
    const src = fs.readFileSync(path.join(rootDir, relPath), "utf8");
    const scrollDivMatch = src.match(/ref=\{scrollBodyRef\}[\s\S]{0,260}?className="([^"]+)"/);
    assert.ok(scrollDivMatch, `${relPath}에 scrollBodyRef 스크롤 컨테이너가 있어야 한다`);
    assert.match(scrollDivMatch[1], /-mx-1/, `${relPath} 스크롤 컨테이너는 포커스 링 잘림 방지를 위해 -mx-1을 가져야 한다`);
    assert.match(scrollDivMatch[1], /\bpx-1\b/, `${relPath} 스크롤 컨테이너는 포커스 링 잘림 방지를 위해 px-1을 가져야 한다`);
    assert.match(scrollDivMatch[1], /\bpy-1\b/, `${relPath} 스크롤 컨테이너는 상하 포커스 링 잘림 방지를 위해 py-1을 가져야 한다`);
  }

  for (const relPath of [
    "components/database/bank-memo-rules-section.tsx",
    "components/database/database-view.tsx",
    "components/settings/currency-selection-section.tsx",
    "components/electric/electric-rate-form.tsx",
  ]) {
    const src = fs.readFileSync(path.join(rootDir, relPath), "utf8");
    assert.match(src, /appearance-none[^"\n]*rounded-md border/, `${relPath} 입력칸에도 계산 탭과 동일한 appearance-none이 있어야 한다`);
  }
});

function boxesOverlap(a, b) {
  const aLeft = a.x - a.width / 2;
  const aRight = a.x + a.width / 2;
  const aTop = a.y - a.height / 2;
  const aBottom = a.y + a.height / 2;

  const bLeft = b.x - b.width / 2;
  const bRight = b.x + b.width / 2;
  const bTop = b.y - b.height / 2;
  const bBottom = b.y + b.height / 2;

  return aLeft < bRight && aRight > bLeft && aTop < bBottom && aBottom > bTop;
}

test("심 4: 분석 탭 파이 차트 라벨 레이아웃은 극단 분포에서도 라벨끼리 겹치지 않고 컨테이너 안에 배치된다", () => {
  const {
    PIE_CHART_WIDTH,
    PIE_CHART_HEIGHT,
    computePieLabelPositions,
  } = requireProject("lib/analytics/pie-labels.ts");

  const distributions = [
    {
      name: "1개 지배 + 5개 소수 조각",
      summaries: [
        { category: "주거", percent: 90, color: "#4fc9c1" },
        { category: "식비", percent: 2, color: "#f85f5a" },
        { category: "생활", percent: 2, color: "#ff9f4a" },
        { category: "유흥", percent: 2, color: "#ffd34f" },
        { category: "깨비", percent: 2, color: "#62c96b" },
        { category: "기타", percent: 2, color: "#5b8def" },
      ],
    },
    {
      name: "2개 지배 + 4개 소수 조각",
      summaries: [
        { category: "식비", percent: 50, color: "#f85f5a" },
        { category: "주거", percent: 40, color: "#4fc9c1" },
        { category: "생활", percent: 3, color: "#ff9f4a" },
        { category: "유흥", percent: 3, color: "#ffd34f" },
        { category: "깨비", percent: 2, color: "#62c96b" },
        { category: "기타", percent: 2, color: "#5b8def" },
      ],
    },
    {
      name: "6개 균등 분할",
      summaries: [
        { category: "식비", percent: 16.7, color: "#f85f5a" },
        { category: "생활", percent: 16.7, color: "#ff9f4a" },
        { category: "유흥", percent: 16.7, color: "#ffd34f" },
        { category: "깨비", percent: 16.7, color: "#62c96b" },
        { category: "주거", percent: 16.6, color: "#4fc9c1" },
        { category: "기타", percent: 16.6, color: "#5b8def" },
      ],
    },
    {
      name: "단일 100% 카테고리",
      summaries: [
        { category: "식비", percent: 100, color: "#f85f5a" },
      ],
    },
  ];

  for (const scenario of distributions) {
    const labels = computePieLabelPositions(scenario.summaries);
    assert.equal(labels.length, scenario.summaries.length, `${scenario.name}: 라벨 개수 일치`);

    for (const label of labels) {
      assert.ok(label.x - label.width / 2 >= 0, `${scenario.name}/${label.category}: 왼쪽 경계 초과`);
      assert.ok(label.x + label.width / 2 <= PIE_CHART_WIDTH, `${scenario.name}/${label.category}: 오른쪽 경계 초과`);
      assert.ok(label.y - label.height / 2 >= 0, `${scenario.name}/${label.category}: 상단 경계 초과`);
      assert.ok(label.y + label.height / 2 <= PIE_CHART_HEIGHT, `${scenario.name}/${label.category}: 하단 경계 초과`);
      assert.ok(label.leftPercent >= 8 && label.leftPercent <= 92, `${scenario.name}/${label.category}: leftPercent 안전 범위`);
      assert.ok(label.topPercent >= 6 && label.topPercent <= 94, `${scenario.name}/${label.category}: topPercent 안전 범위`);
    }

    for (let i = 0; i < labels.length; i += 1) {
      for (let j = i + 1; j < labels.length; j += 1) {
        assert.equal(
          boxesOverlap(labels[i], labels[j]),
          false,
          `${scenario.name}: ${labels[i].category}(${labels[i].x},${labels[i].y})와 ${labels[j].category}(${labels[j].x},${labels[j].y}) 라벨이 겹침`,
        );
      }
    }
  }

  // AnalyticsView 파이 차트가 computePieLabelPositions와 지시선(polyline/line)을 사용한다.
  const analyticsSrc = fs.readFileSync(path.join(rootDir, "components/analytics/analytics-view.tsx"), "utf8");
  assert.match(analyticsSrc, /computePieLabelPositions/, "AnalyticsView가 computePieLabelPositions를 사용해야 한다");
  assert.match(analyticsSrc, /<(?:polyline|line)\b/, "AnalyticsView 파이 차트에 라벨 지시선이 있어야 한다");
});

test("심 5: 설정 탭 테마 선택(기기 자동·라이트·다크)이 저장·DOM 적용·CSS 강제 오버라이드 계약을 충족한다", () => {
  const {
    THEME_STORAGE_KEY,
    THEME_INIT_SCRIPT,
    LIGHT_THEME_COLOR,
    DARK_THEME_COLOR,
    normalizeThemePreference,
    readStoredThemePreference,
    writeStoredThemePreference,
    applyThemePreference,
  } = requireProject("lib/ui/theme.ts");

  assert.equal(THEME_STORAGE_KEY, "rhojoonviet.theme");
  assert.equal(normalizeThemePreference("light"), "light");
  assert.equal(normalizeThemePreference("dark"), "dark");
  assert.equal(normalizeThemePreference("system"), "system");
  assert.equal(normalizeThemePreference("invalid"), "system");
  assert.equal(normalizeThemePreference(null), "system");

  // localStorage 저장·조회·기본값 정리
  const store = new Map();
  const fakeStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
  assert.equal(readStoredThemePreference(fakeStorage), "system");
  writeStoredThemePreference("dark", fakeStorage);
  assert.equal(readStoredThemePreference(fakeStorage), "dark");
  writeStoredThemePreference("light", fakeStorage);
  assert.equal(readStoredThemePreference(fakeStorage), "light");
  writeStoredThemePreference("system", fakeStorage);
  assert.equal(readStoredThemePreference(fakeStorage), "system");
  assert.equal(store.has(THEME_STORAGE_KEY), false, "system 선택 시 저장 키를 정리해 기본 상태를 유지해야 한다");

  // DOM data-theme 및 theme-color 메타 태그 적용
  const dataset = {};
  let overrideMeta = null;
  const fakeDoc = {
    documentElement: { dataset },
    head: {
      appendChild: (node) => { overrideMeta = node; },
    },
    querySelector: (selector) => (selector === 'meta[data-app-theme-color="true"]' ? overrideMeta : null),
    createElement: () => {
      const attrs = {};
      return {
        attrs,
        setAttribute: (k, v) => { attrs[k] = v; },
        getAttribute: (k) => attrs[k] ?? null,
        remove: () => { overrideMeta = null; },
      };
    },
  };

  applyThemePreference("dark", fakeDoc, false);
  assert.equal(dataset.theme, "dark");
  assert.equal(overrideMeta?.getAttribute("content"), DARK_THEME_COLOR);

  applyThemePreference("light", fakeDoc, true);
  assert.equal(dataset.theme, "light");
  assert.equal(overrideMeta?.getAttribute("content"), LIGHT_THEME_COLOR);

  applyThemePreference("system", fakeDoc, true);
  assert.equal(dataset.theme, undefined, "system 선택 시 data-theme 속성을 제거해야 한다");
  assert.equal(overrideMeta, null, "system 선택 시 theme-color 오버라이드 메타를 제거해야 한다");

  // 초기 FOUC 방지 스크립트 및 layout 연결 확인
  assert.match(THEME_INIT_SCRIPT, /rhojoonviet\.theme/);
  assert.match(THEME_INIT_SCRIPT, /dataset\.theme/);
  const layoutSrc = fs.readFileSync(path.join(rootDir, "app/layout.tsx"), "utf8");
  assert.match(layoutSrc, /THEME_INIT_SCRIPT/, "app/layout.tsx가 FOUC 방지 THEME_INIT_SCRIPT를 주입해야 한다");
  assert.match(layoutSrc, /suppressHydrationWarning/, "html 요소에 suppressHydrationWarning이 있어야 한다");

  // globals.css 강제 다크·라이트 오버라이드 및 Tailwind v4 custom dark variant 확인
  const css = fs.readFileSync(path.join(rootDir, "app/globals.css"), "utf8");
  assert.match(css, /:root\[data-theme="dark"\]/, "강제 다크 모드용 :root[data-theme=\"dark\"] 블록이 있어야 한다");
  assert.match(css, /:root:not\(\[data-theme="light"\]\)/, "OS 다크 미디어 쿼리가 강제 라이트 모드를 덮어쓰지 않아야 한다");
  assert.match(css, /@custom-variant dark\b/, "Tailwind v4 dark: 유틸리티가 data-theme=\"dark\"와 system dark를 모두 따르도록 @custom-variant dark가 있어야 한다");

  // ThemeSelectionSection UI 계약 (3개 버튼, 44px 높이, aria-pressed, DatabaseView 연결)
  const { ThemeSelectionSection } = requireProject("components/settings/theme-selection-section.tsx");
  const html = renderToStaticMarkup(React.createElement(ThemeSelectionSection));
  assert.match(html, /화면 모드/);
  assert.match(html, /기기 자동/);
  assert.match(html, /라이트/);
  assert.match(html, /다크/);
  const buttons = html.match(/<button\b[^>]*>/g) ?? [];
  assert.equal(buttons.length, 3, "테마 선택 세그먼트 버튼은 3개여야 한다");
  for (const button of buttons) {
    assert.match(button, /aria-pressed="(?:true|false)"/, "각 테마 버튼에 aria-pressed가 있어야 한다");
    assert.match(button, /\b(?:h-11|min-h-11)\b/, "각 테마 버튼 높이는 최소 44px(h-11)이어야 한다");
    assert.match(button, /focus-visible:/, "각 테마 버튼에 focus-visible 링이 있어야 한다");
  }

  const databaseViewSrc = fs.readFileSync(path.join(rootDir, "components/database/database-view.tsx"), "utf8");
  assert.match(databaseViewSrc, /ThemeSelectionSection/, "설정 탭(DatabaseView)에 ThemeSelectionSection이 렌더링되어야 한다");
});
