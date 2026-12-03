/* eslint-disable @typescript-eslint/no-require-imports */

const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const { requireProject, test } = require("./harness.cjs");

function renderWithAppSettings(element) {
  const { AppSettingsProvider } = requireProject("components/settings/app-settings-provider.tsx");
  return renderToStaticMarkup(React.createElement(AppSettingsProvider, null, element));
}

function makeElectricResponse(overrides = {}) {
  return {
    supabaseConfigured: true,
    summary: {
      month: "2026-10",
      baseDate: "2026-10-01",
      baseMeterValue: "1200.5",
      latestDate: "2026-10-15",
      latestMeterValue: "1350.5",
      totalUsage: "150",
      totalAmountVnd: "660000",
      totalAmountKrw: "33000",
      averageDailyAmountVnd: "47143",
      averageDailyAmountKrw: "2357",
      daysFromBase: 14,
      vndToKrw: "0.05",
      guideMessage: null,
      electricityRateAmount: "4400",
      electricityRateCurrency: "VND",
      electricityRateToKrw: "0.05",
      ...(overrides.summary ?? {}),
    },
    readings: overrides.readings ?? [],
    ...overrides,
  };
}

function noop() {}

test("전기 탭은 영문 제목·환경변수 문구·금지 용어를 제거하고 도메인 용어(전기 기록)와 빈 상태 다음 행동을 안내한다", () => {
  const { ElectricRateForm } = requireProject("components/electric/electric-rate-form.tsx");
  const { ElectricReadingHistory } = requireProject("components/electric/electric-reading-history.tsx");
  const { ElectricView } = requireProject("components/electric/electric-view.tsx");
  const { deleteCachedResponses, setCachedResponse } = requireProject("lib/client/response-cache.ts");

  // 1. ElectricRateForm: "Electricity Price" 대신 "전기 단가" 사용
  const rateHtml = renderToStaticMarkup(
    React.createElement(ElectricRateForm, {
      isEditingRate: false,
      rateDraft: "4400",
      rateSaving: false,
      displayedRate: "4400",
      selectedCurrency: "VND",
      selectedCurrencyVersion: 0,
      setRateDraft: noop,
      setEditingRate: noop,
      setEditingRateVersion: noop,
      setSaveState: noop,
      saveElectricityRate: async () => {},
    }),
  );
  assert.doesNotMatch(rateHtml, /Electricity Price/);
  assert.match(rateHtml, /전기 단가/);

  // 2. ElectricView (supabaseConfigured: false): 내부 환경변수 이름 및 금지 용어("전기 데이터") 미노출
  setCachedResponse(
    "/api/electric-readings",
    makeElectricResponse({ supabaseConfigured: false, readings: [] }),
  );
  let unconfiguredHtml = "";
  try {
    unconfiguredHtml = renderWithAppSettings(React.createElement(ElectricView));
  } finally {
    deleteCachedResponses((key) => key.startsWith("/api/electric-readings"));
  }
  assert.doesNotMatch(unconfiguredHtml, /Supabase/i);
  assert.doesNotMatch(unconfiguredHtml, /환경변수/);
  assert.doesNotMatch(unconfiguredHtml, /전기 데이터/);
  assert.doesNotMatch(unconfiguredHtml, /Electricity Price/);
  assert.match(unconfiguredHtml, /전기 기록/);

  // 3. ElectricReadingHistory: 빈 상태에서 도메인 용어 "전기 기록"과 첫 계량기 수치 입력 유도 문구 표시
  const emptyHistoryHtml = renderToStaticMarkup(
    React.createElement(ElectricReadingHistory, {
      loading: false,
      data: makeElectricResponse({ readings: [] }),
      readings: [],
      displayedReadings: [],
      selectedReadingId: null,
      setSelectedReadingId: noop,
      editingReadingId: null,
      setEditingReadingId: noop,
      editMeterValue: "",
      setEditMeterValue: noop,
      editReadingDate: "",
      setEditReadingDate: noop,
      setPendingDelete: noop,
      saving: false,
      mutatingId: null,
      pendingReplacement: null,
      setSaveState: noop,
      formatKrwForDisplay: (krw) => `${krw} KRW`,
      mutations: { updateReading: async () => {} },
    }),
  );
  assert.match(emptyHistoryHtml, />전기 기록<\/h2>/);
  assert.doesNotMatch(emptyHistoryHtml, /전기 데이터/);
  assert.match(emptyHistoryHtml, /첫 계량기 수치/);
  assert.match(emptyHistoryHtml, /입력/);

  // 4. ElectricReadingHistory: 초기 로딩 중(data 없음)에는 "불러오는 중입니다." 유지
  const loadingHistoryHtml = renderToStaticMarkup(
    React.createElement(ElectricReadingHistory, {
      loading: true,
      data: null,
      readings: [],
      displayedReadings: [],
      selectedReadingId: null,
      setSelectedReadingId: noop,
      editingReadingId: null,
      setEditingReadingId: noop,
      editMeterValue: "",
      setEditMeterValue: noop,
      editReadingDate: "",
      setEditReadingDate: noop,
      setPendingDelete: noop,
      saving: false,
      mutatingId: null,
      pendingReplacement: null,
      setSaveState: noop,
      formatKrwForDisplay: (krw) => `${krw} KRW`,
      mutations: { updateReading: async () => {} },
    }),
  );
  assert.match(loadingHistoryHtml, /불러오는 중입니다\./);
  assert.doesNotMatch(loadingHistoryHtml, /첫 계량기 수치/);
});

const SUB_11PX_CLASS = /(?:^|[\s"])text-\[(?:[0-9]|10)(?:\.\d+)?px\](?=[\s"])/;

test("전기 월 요약과 입력·기록·교체 대화상자는 11px+ 글자 크기, 14px+ 일자 입력, 지표 줄바꿈/반응형 배치, tabular-nums를 충족한다", () => {
  const { ElectricMonthSummary } = requireProject("components/electric/electric-month-summary.tsx");
  const { ElectricRateForm } = requireProject("components/electric/electric-rate-form.tsx");
  const { ElectricReadingForm } = requireProject("components/electric/electric-reading-form.tsx");
  const { ElectricReadingHistory } = requireProject("components/electric/electric-reading-history.tsx");
  const { ElectricReplacementDialog } = requireProject("components/electric/electric-replacement-dialog.tsx");

  const sampleSummary = makeElectricResponse().summary;
  const sampleReading = {
    id: "reading-1",
    readingDate: "2026-10-15",
    meterValue: "1350.5",
    rateVndPerUnit: "4400",
    vndToKrw: "0.05",
    rateAmountPerUnit: "4400",
    rateCurrency: "VND",
    rateToKrw: "0.05",
    dailyUsage: "10.71",
    dailyAmountVnd: "47143",
    dailyAmountKrw: "2357",
    cumulativeUsage: "150",
    cumulativeAmountVnd: "660000",
    cumulativeAmountKrw: "33000",
    createdAt: "2026-10-15T00:00:00.000Z",
    updatedAt: "2026-10-15T00:00:00.000Z",
  };

  // 1. ElectricMonthSummary: 9px/10px 제거, 반응형 auto-fit 배치, overflow-hidden/whitespace-nowrap 절단 제거, tabular-nums
  const summaryHtml = renderToStaticMarkup(
    React.createElement(ElectricMonthSummary, {
      monthNavDisabled: false,
      changeViewedMonth: noop,
      viewedMonth: "2026-10",
      lastMonth: "2026-10",
      currency: "VND",
      selectedCurrency: "VND",
      selectedCurrencyVersion: 0,
      setCurrencySelection: noop,
      summary: sampleSummary,
      displayedTotalAmount: "99,999,999 VND",
      displayedAverageAmount: "3,333,333 VND",
    }),
  );

  assert.doesNotMatch(summaryHtml, SUB_11PX_CLASS, "월 요약에 9px/10px 폰트가 남아 있으면 안 됩니다");
  assert.match(summaryHtml, /grid-cols-\[repeat\(auto-fit,minmax\(/, "3개 지표는 글꼴 확대(200%)에 대응하는 auto-fit 반응형 그리드여야 합니다");
  assert.doesNotMatch(summaryHtml, /grid-cols-\[minmax\(0,0\.7fr\)/, "고정 비율 3열 그리드는 200% 확대에서 잘리므로 제거해야 합니다");

  // 3개 지표 값 p 태그 각각: overflow-hidden·whitespace-nowrap 절단 없고 break-words + tabular-nums
  for (const expectedValue of ["150", "99,999,999 VND", "3,333,333 VND"]) {
    const escaped = expectedValue.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const metricValueMatch = summaryHtml.match(new RegExp(`<p[^>]*>${escaped}(?:<span[^>]*>kWh<\\/span>)?<\\/p>`));
    assert.ok(metricValueMatch, `지표 값(${expectedValue})이 렌더링되어야 합니다`);
    assert.doesNotMatch(metricValueMatch[0], /\boverflow-hidden\b/, `지표(${expectedValue})에 overflow-hidden 절단이 없어야 합니다`);
    assert.doesNotMatch(metricValueMatch[0], /\bwhitespace-nowrap\b/, `지표(${expectedValue})에 whitespace-nowrap 절단이 없어야 합니다`);
    assert.match(metricValueMatch[0], /\bbreak-words\b/, `지표(${expectedValue})는 긴 금액 줄바꿈을 지원해야 합니다`);
    assert.match(metricValueMatch[0], /\btabular-nums\b/, `지표(${expectedValue})에 tabular-nums가 적용되어야 합니다`);
  }

  // kWh 단위: 11px 이상
  const kwhSpanMatch = summaryHtml.match(/<span[^>]*>kWh<\/span>/);
  assert.ok(kwhSpanMatch, "kWh 단위 span이 렌더링되어야 합니다");
  assert.doesNotMatch(kwhSpanMatch[0], SUB_11PX_CLASS);
  assert.match(kwhSpanMatch[0], /text-\[11px\]|text-xs/);

  // 기준/최근 줄: 11px 이상, tabular-nums, 절단(overflow-hidden/truncate) 제거 및 줄바꿈 허용
  const baseLatestMatch = summaryHtml.match(/<div[^>]*>[^<]*<p[^>]*>기준[\s\S]*?최근[\s\S]*?<\/div>/);
  assert.ok(baseLatestMatch, "기준/최근 줄이 렌더링되어야 합니다");
  assert.doesNotMatch(baseLatestMatch[0], SUB_11PX_CLASS);
  assert.doesNotMatch(baseLatestMatch[0], /\boverflow-hidden\b/);
  assert.doesNotMatch(baseLatestMatch[0], /\btruncate\b/);
  assert.match(baseLatestMatch[0], /\btabular-nums\b/);
  assert.match(baseLatestMatch[0], /\bflex-wrap\b/);

  // 2. ElectricReadingForm: 일자 입력 640px 초과에서도 14px+(text-sm), appearance-none/w-full/min-w-0 유지, tabular-nums
  const readingFormHtml = renderToStaticMarkup(
    React.createElement(ElectricReadingForm, {
      handleSave: async () => {},
      saving: false,
      pendingReplacement: null,
      readingDate: "2026-10-15",
      setReadingDate: noop,
      meterValue: "1350.5",
      setMeterValue: noop,
      setSaveState: noop,
      latestMeterHint: "1,300",
      electricQuery: {
        data: null,
        error: "",
        loading: false,
        month: "2026-10",
        latestMonth: "2026-10",
        latestReading: { readingDate: "2026-10-10", meterValue: "1300" },
        reload: async () => {},
        setMonth: noop,
        update: noop,
      },
      canSave: true,
      ratePending: false,
    }),
  );
  assert.doesNotMatch(readingFormHtml, SUB_11PX_CLASS);
  const dateInputMatch = readingFormHtml.match(/<input[^>]*type="date"[^>]*>/);
  assert.ok(dateInputMatch, "일자 입력 input이 렌더링되어야 합니다");
  assert.match(dateInputMatch[0], /\btext-sm\b/, "일자 입력은 640px 초과 폭에서도 14px(text-sm) 이상이어야 합니다");
  assert.doesNotMatch(dateInputMatch[0], /text-\[11px\]|text-xs/);
  assert.match(dateInputMatch[0], /\bappearance-none\b/);
  assert.match(dateInputMatch[0], /\bw-full\b/);
  assert.match(dateInputMatch[0], /\bmin-w-0\b/);
  assert.match(dateInputMatch[0], /\btabular-nums\b/);

  const meterInputMatch = readingFormHtml.match(/<input[^>]*inputMode="decimal"[^>]*>/);
  assert.ok(meterInputMatch, "계량기 수치 input이 렌더링되어야 합니다");
  assert.match(meterInputMatch[0], /\btabular-nums\b/);

  // 3. ElectricRateForm: 단가 입력 tabular-nums
  const rateFormHtml = renderToStaticMarkup(
    React.createElement(ElectricRateForm, {
      isEditingRate: true,
      rateDraft: "4400",
      rateSaving: false,
      displayedRate: "4400",
      selectedCurrency: "VND",
      selectedCurrencyVersion: 0,
      setRateDraft: noop,
      setEditingRate: noop,
      setEditingRateVersion: noop,
      setSaveState: noop,
      saveElectricityRate: async () => {},
    }),
  );
  assert.doesNotMatch(rateFormHtml, SUB_11PX_CLASS);
  assert.match(rateFormHtml, /<input[^>]*tabular-nums[^>]*>/);

  // 4. ElectricReadingHistory (목록 + 인라인 수정): 모든 수치/금액·입력에 tabular-nums
  const historyEditHtml = renderToStaticMarkup(
    React.createElement(ElectricReadingHistory, {
      loading: false,
      data: makeElectricResponse({ readings: [sampleReading] }),
      readings: [sampleReading],
      displayedReadings: [sampleReading],
      selectedReadingId: sampleReading.id,
      setSelectedReadingId: noop,
      editingReadingId: sampleReading.id,
      setEditingReadingId: noop,
      editMeterValue: "1350.5",
      setEditMeterValue: noop,
      editReadingDate: "2026-10-15",
      setEditReadingDate: noop,
      setPendingDelete: noop,
      saving: false,
      mutatingId: null,
      pendingReplacement: null,
      setSaveState: noop,
      formatKrwForDisplay: (krw) => `${krw} KRW`,
      mutations: { updateReading: async () => {} },
    }),
  );
  assert.doesNotMatch(historyEditHtml, SUB_11PX_CLASS);
  assert.match(historyEditHtml, /<p[^>]*tabular-nums[^>]*>1,350\.5<\/p>/);
  assert.match(historyEditHtml, /<p[^>]*tabular-nums[^>]*>2357 KRW<\/p>/);
  assert.match(historyEditHtml, /<p[^>]*tabular-nums[^>]*>33000 KRW<\/p>/);
  for (const inputTag of historyEditHtml.match(/<input[^>]*>/g) ?? []) {
    assert.match(inputTag, /\btabular-nums\b/, `기록 인라인 수정 input에 tabular-nums가 있어야 합니다 (${inputTag})`);
  }

  // 5. ElectricReplacementDialog: 기존·새 계량기 수치에 tabular-nums
  const replacementHtml = renderToStaticMarkup(
    React.createElement(ElectricReplacementDialog, {
      readingDate: "2026-10-15",
      previousValue: "1,300",
      nextValue: "1,350.5",
      saving: false,
      error: "",
      onCancel: noop,
      onConfirm: noop,
    }),
  );
  assert.doesNotMatch(replacementHtml, SUB_11PX_CLASS);
  assert.match(replacementHtml, /<dd[^>]*tabular-nums[^>]*>1,300<\/dd>/);
  assert.match(replacementHtml, /<dd[^>]*tabular-nums[^>]*>1,350\.5<\/dd>/);
});

const FORBIDDEN_HARDCODED_COLORS =
  /(?:^|[\s":])(bg-white|bg-slate-\d+|text-slate-\d+|text-white|border-slate-\d+|ring-emerald-\d+)(?=[\s"/])/;

test("전기 탭과 교체 확인 대화상자 전체는 시맨틱 다크/고대비 토큰과 focus-visible 링을 적용하고 D-027 전기 요금 공식을 유지한다", () => {
  const { ElectricMonthSummary } = requireProject("components/electric/electric-month-summary.tsx");
  const { ElectricRateForm } = requireProject("components/electric/electric-rate-form.tsx");
  const { ElectricReadingForm } = requireProject("components/electric/electric-reading-form.tsx");
  const { ElectricReadingHistory } = requireProject("components/electric/electric-reading-history.tsx");
  const { ElectricReplacementDialog } = requireProject("components/electric/electric-replacement-dialog.tsx");
  const { ElectricView } = requireProject("components/electric/electric-view.tsx");
  const { deleteCachedResponses, setCachedResponse } = requireProject("lib/client/response-cache.ts");
  const { buildElectricReadingsResponse } = requireProject("lib/electric/calculations.ts");

  const sampleSummary = makeElectricResponse().summary;
  const sampleReading = {
    id: "reading-1",
    readingDate: "2026-10-15",
    meterValue: "1350.5",
    rateVndPerUnit: "4400",
    vndToKrw: "0.05",
    rateAmountPerUnit: "4400",
    rateCurrency: "VND",
    rateToKrw: "0.05",
    dailyUsage: "10.71",
    dailyAmountVnd: "47143",
    dailyAmountKrw: "2357",
    cumulativeUsage: "150",
    cumulativeAmountVnd: "660000",
    cumulativeAmountKrw: "33000",
    createdAt: "2026-10-15T00:00:00.000Z",
    updatedAt: "2026-10-15T00:00:00.000Z",
  };

  setCachedResponse("/api/electric-readings", makeElectricResponse({ readings: [sampleReading] }));
  let viewHtml = "";
  try {
    viewHtml = renderWithAppSettings(React.createElement(ElectricView));
  } finally {
    deleteCachedResponses((key) => key.startsWith("/api/electric-readings"));
  }

  const rateViewHtml = renderToStaticMarkup(
    React.createElement(ElectricRateForm, {
      isEditingRate: false,
      rateDraft: "4400",
      rateSaving: false,
      displayedRate: "4400",
      selectedCurrency: "VND",
      selectedCurrencyVersion: 0,
      setRateDraft: noop,
      setEditingRate: noop,
      setEditingRateVersion: noop,
      setSaveState: noop,
      saveElectricityRate: async () => {},
    }),
  );

  const rateEditHtml = renderToStaticMarkup(
    React.createElement(ElectricRateForm, {
      isEditingRate: true,
      rateDraft: "4500",
      rateSaving: false,
      displayedRate: "4400",
      selectedCurrency: "VND",
      selectedCurrencyVersion: 0,
      setRateDraft: noop,
      setEditingRate: noop,
      setEditingRateVersion: noop,
      setSaveState: noop,
      saveElectricityRate: async () => {},
    }),
  );

  const readingFormHtml = renderToStaticMarkup(
    React.createElement(ElectricReadingForm, {
      handleSave: async () => {},
      saving: false,
      pendingReplacement: null,
      readingDate: "2026-10-15",
      setReadingDate: noop,
      meterValue: "1350.5",
      setMeterValue: noop,
      setSaveState: noop,
      latestMeterHint: "1,300",
      electricQuery: {
        data: null,
        error: "",
        loading: false,
        month: "2026-10",
        latestMonth: "2026-10",
        latestReading: { readingDate: "2026-10-10", meterValue: "1300" },
        reload: async () => {},
        setMonth: noop,
        update: noop,
      },
      canSave: true,
      ratePending: false,
    }),
  );

  const summaryHtml = renderToStaticMarkup(
    React.createElement(ElectricMonthSummary, {
      monthNavDisabled: false,
      changeViewedMonth: noop,
      viewedMonth: "2026-10",
      lastMonth: "2026-10",
      currency: "VND",
      selectedCurrency: "VND",
      selectedCurrencyVersion: 0,
      setCurrencySelection: noop,
      summary: sampleSummary,
      displayedTotalAmount: "660,000 VND",
      displayedAverageAmount: "47,143 VND",
    }),
  );

  const historySelectedHtml = renderToStaticMarkup(
    React.createElement(ElectricReadingHistory, {
      loading: false,
      data: makeElectricResponse({ readings: [sampleReading] }),
      readings: [sampleReading],
      displayedReadings: [sampleReading],
      selectedReadingId: sampleReading.id,
      setSelectedReadingId: noop,
      editingReadingId: null,
      setEditingReadingId: noop,
      editMeterValue: "",
      setEditMeterValue: noop,
      editReadingDate: "",
      setEditReadingDate: noop,
      setPendingDelete: noop,
      saving: false,
      mutatingId: null,
      pendingReplacement: null,
      setSaveState: noop,
      formatKrwForDisplay: (krw) => `${krw} KRW`,
      mutations: { updateReading: async () => {} },
    }),
  );

  const historyEditHtml = renderToStaticMarkup(
    React.createElement(ElectricReadingHistory, {
      loading: false,
      data: makeElectricResponse({ readings: [sampleReading] }),
      readings: [sampleReading],
      displayedReadings: [sampleReading],
      selectedReadingId: sampleReading.id,
      setSelectedReadingId: noop,
      editingReadingId: sampleReading.id,
      setEditingReadingId: noop,
      editMeterValue: "1350.5",
      setEditMeterValue: noop,
      editReadingDate: "2026-10-15",
      setEditReadingDate: noop,
      setPendingDelete: noop,
      saving: false,
      mutatingId: null,
      pendingReplacement: null,
      setSaveState: noop,
      formatKrwForDisplay: (krw) => `${krw} KRW`,
      mutations: { updateReading: async () => {} },
    }),
  );

  const replacementHtml = renderToStaticMarkup(
    React.createElement(ElectricReplacementDialog, {
      readingDate: "2026-10-15",
      previousValue: "1,300",
      nextValue: "1,350.5",
      saving: false,
      error: "다시 확인해 주세요.",
      onCancel: noop,
      onConfirm: noop,
    }),
  );

  for (const [label, html] of [
    ["ElectricView", viewHtml],
    ["ElectricRateForm(view)", rateViewHtml],
    ["ElectricRateForm(edit)", rateEditHtml],
    ["ElectricReadingForm", readingFormHtml],
    ["ElectricMonthSummary", summaryHtml],
    ["ElectricReadingHistory(selected)", historySelectedHtml],
    ["ElectricReadingHistory(edit)", historyEditHtml],
    ["ElectricReplacementDialog", replacementHtml],
  ]) {
    assert.doesNotMatch(
      html,
      FORBIDDEN_HARDCODED_COLORS,
      `${label}: 하드코딩 라이트 색(bg-white/bg-slate-*/text-slate-*/border-slate-*/ring-emerald-*)이 남아 있지 않아야 합니다`,
    );
    assert.doesNotMatch(html, SUB_11PX_CLASS, `${label}: 9px/10px 폰트가 없어야 합니다`);

    const controls = [
      ...(html.match(/<button[^>]*>/g) ?? []),
      ...(html.match(/<input[^>]*>/g) ?? []),
    ];
    assert.ok(controls.length > 0, `${label}: 인터랙티브 컨트롤이 렌더링되어야 합니다`);
    for (const tag of controls) {
      assert.match(tag, /focus-visible:ring-2/, `${label}: 모든 button/input에 focus-visible:ring-2가 있어야 합니다 (${tag})`);
      assert.match(tag, /focus-visible:ring-\[var\(--focus-ring\)\]/, `${label}: focus-visible 링 색상은 --focus-ring 토큰이어야 합니다 (${tag})`);
    }
  }

  // 시맨틱 표면·텍스트·테두리 토큰 확인
  assert.match(rateViewHtml, /bg-\[var\(--surface\)\]/);
  assert.match(rateViewHtml, /bg-\[var\(--surface-subtle\)\]/);
  assert.match(summaryHtml, /bg-\[var\(--surface-subtle\)\]/);
  assert.match(summaryHtml, /text-\[var\(--foreground\)\]/);
  assert.match(replacementHtml, /bg-\[var\(--surface-elevated\)\]/);
  assert.match(replacementHtml, /ring-1 ring-\[var\(--border\)\]/);
  assert.match(replacementHtml, /bg-\[var\(--surface-subtle\)\]/);
  assert.match(replacementHtml, /text-\[var\(--foreground\)\]/);

  // 이전/다음 달 버튼 44px 터치 타겟 유지
  const monthNavButtons = summaryHtml.match(/<button[^>]*data-electric-month-nav="[^"]+"[^>]*>/g) ?? [];
  assert.equal(monthNavButtons.length, 2);
  for (const buttonTag of monthNavButtons) {
    assert.match(buttonTag, /\bh-11\b/);
    assert.match(buttonTag, /\bw-11\b/);
  }

  // D-027 전기 요금 공식 및 0 나누기 방어 회귀 확인
  const firstOnly = buildElectricReadingsResponse(
    [
      {
        id: "r1",
        reading_date: "2026-10-01",
        meter_value: "100",
        rate_vnd_per_unit: "4400",
        vnd_to_krw: "0.05",
        rate_amount_per_unit: "4400",
        rate_currency: "VND",
        rate_to_krw: "0.05",
      },
    ],
    "2026-10",
    true,
  );
  assert.equal(firstOnly.summary.totalUsage, "0");
  assert.equal(firstOnly.summary.averageDailyAmountVnd, "0");
  assert.equal(firstOnly.summary.averageDailyAmountKrw, "0");

  const twoReadings = buildElectricReadingsResponse(
    [
      {
        id: "r1",
        reading_date: "2026-10-01",
        meter_value: "100",
        rate_vnd_per_unit: "4400",
        vnd_to_krw: "0.05",
        rate_amount_per_unit: "4400",
        rate_currency: "VND",
        rate_to_krw: "0.05",
      },
      {
        id: "r2",
        reading_date: "2026-10-11",
        meter_value: "150",
        rate_vnd_per_unit: "4400",
        vnd_to_krw: "0.05",
        rate_amount_per_unit: "4400",
        rate_currency: "VND",
        rate_to_krw: "0.05",
      },
    ],
    "2026-10",
    true,
  );
  assert.equal(twoReadings.summary.totalUsage, "50");
  assert.equal(twoReadings.summary.totalAmountVnd, "220000");
  assert.equal(twoReadings.summary.totalAmountKrw, "11000");
  assert.equal(twoReadings.summary.averageDailyAmountVnd, "22000");
  assert.equal(twoReadings.summary.averageDailyAmountKrw, "1100");
});
