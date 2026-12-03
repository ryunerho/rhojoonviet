/* eslint-disable @typescript-eslint/no-require-imports */

const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const { requireProject, runTranspiledInContext, test, vm } = require("./harness.cjs");

function createHookReact(stateOverrides = []) {
  let stateIndex = 0;
  return {
    ...React,
    useState: (initial) => {
      const idx = stateIndex++;
      const hasOverride = idx in stateOverrides && stateOverrides[idx] !== undefined;
      const value = hasOverride
        ? stateOverrides[idx]
        : (typeof initial === "function" ? initial() : initial);
      return [value, () => {}];
    },
  };
}

function renderDatabaseView({
  selectedCurrency = "VND",
  search = {},
  excel = {},
  edit = {},
  bankMemoRulesMarkup = React.createElement("div", { "data-testid": "bank-memo-rules-stub" }),
} = {}) {
  const defaultSearch = {
    searchQuery: "",
    setSearchQuery: () => {},
    searchResults: [],
    searching: false,
    searchSubmitted: false,
    searchStatus: { type: "idle", message: "" },
    setSearchStatus: () => {},
    searchInputError: false,
    setSearchInputError: () => {},
    handleSearch: () => {},
    clearSearch: () => {},
    refreshSearchResults: async () => {},
    refreshAfterImport: async () => {},
    ...search,
  };
  const defaultExcel = {
    scope: "all",
    from: "2026-12-01",
    to: "2026-12-03",
    setFrom: () => {},
    setTo: () => {},
    rangeChanged: false,
    file: null,
    preview: null,
    confirmed: false,
    setConfirmed: () => {},
    downloading: false,
    previewing: false,
    committing: false,
    status: { type: "idle", message: "" },
    rangeError: "",
    canCommit: false,
    visibleFileInputError: false,
    resetPreview: () => {},
    handleScopeChange: () => {},
    handleFileChange: () => {},
    handleDownload: () => {},
    handlePreview: () => {},
    handleCommit: () => {},
    ...excel,
  };
  const defaultEdit = {
    editingTransaction: null,
    saving: false,
    deleting: false,
    openEdit: () => {},
    closeEdit: () => {},
    saveEdit: async () => {},
    deleteEdit: async () => {},
    ...edit,
  };

  const context = vm.createContext({
    exports: {},
    require: (request) => {
      if (request === "react") return React;
      if (request === "react/jsx-runtime") return require("react/jsx-runtime");
      if (request === "lucide-react") return require("lucide-react");
      if (request === "@/components/database/bank-memo-rules-section") {
        return { BankMemoRulesSection: () => bankMemoRulesMarkup };
      }
      if (request === "@/components/transactions/transaction-edit-sheet") {
        return { TransactionEditSheet: () => null };
      }
      if (request === "@/components/auth/logout-button") {
        return { LogoutButton: () => React.createElement("button", { type: "button" }, "로그아웃") };
      }
      if (request === "@/components/transactions/use-transaction-edit") {
        return { useTransactionEdit: () => defaultEdit };
      }
      if (request === "@/components/settings/app-settings-provider") {
        return { useAppSettings: () => ({ selectedCurrency }) };
      }
      if (request === "@/components/database/use-transaction-search") {
        return { useTransactionSearch: () => defaultSearch };
      }
      if (request === "@/components/database/use-transactions-excel") {
        return { useTransactionsExcel: () => defaultExcel };
      }
      return requireProject(request.slice(2));
    },
  });

  runTranspiledInContext("components/database/database-view.tsx", context, { jsx: true });
  return renderToStaticMarkup(React.createElement(context.exports.DatabaseView));
}

function renderBankMemoRulesSection({
  rules = [],
  loading = false,
  loadError = null,
  open = false,
  sheetOverrides = [],
} = {}) {
  // BankMemoRulesSection useState order: [rules, loading, loadError, open]
  // BankMemoRulesSheet useState order: [keyword, memo, category, adding, deletingId, edit, savingEdit, confirmingDelete, showSavedPopup, confirmingDiscard, status]
  const combinedOverrides = [rules, loading, loadError, open, ...sheetOverrides];
  const hookReact = createHookReact(combinedOverrides);

  const context = vm.createContext({
    exports: {},
    require: (request) => {
      if (request === "react") return hookReact;
      if (request === "react/jsx-runtime") return require("react/jsx-runtime");
      if (request === "lucide-react") return require("lucide-react");
      if (request === "@/components/ui/use-modal-dialog-focus") {
        return { useModalDialogFocus: () => ({ dialogRef: { current: null }, initialFocusRef: { current: null } }) };
      }
      if (request === "@/components/ui/use-keep-focused-field-visible") {
        return { keepFocusedFieldVisible: () => {}, useKeepFocusedFieldVisible: () => {} };
      }
      return requireProject(request.slice(2));
    },
  });

  runTranspiledInContext("components/database/bank-memo-rules-section.tsx", context, { jsx: true });
  return renderToStaticMarkup(React.createElement(context.exports.BankMemoRulesSection));
}

function renderCurrencySelectionSection({
  selectedCurrency = "VND",
  currencyOptions = [
    { code: "VND", nameKo: "베트남 동", nameEn: "Vietnamese Dong" },
    { code: "USD", nameKo: "미국 달러", nameEn: "US Dollar" },
  ],
  localQaMode = false,
  qaRatesSnapshot = false,
  ratesToKrw = { VND: "0.055", USD: "1400" },
  loadingSettings = false,
  currencySearch = "",
  currencySearchOpen = false,
  currencyDraft = selectedCurrency,
  editingCurrency = false,
  currencySaving = false,
  status = { type: "idle", message: "" },
} = {}) {
  // CurrencySelectionSection useState order:
  // [currencySearch, currencySearchOpen, currencyDraft, editingCurrency, currencySaving, status]
  const hookReact = createHookReact([
    currencySearch,
    currencySearchOpen,
    currencyDraft,
    editingCurrency,
    currencySaving,
    status,
  ]);

  const context = vm.createContext({
    exports: {},
    require: (request) => {
      if (request === "react") return hookReact;
      if (request === "react/jsx-runtime") return require("react/jsx-runtime");
      if (request === "@/components/settings/app-settings-provider") {
        return {
          useAppSettings: () => ({
            selectedCurrency,
            currencyOptions,
            localQaMode,
            qaRatesSnapshot,
            ratesToKrw,
            updateSelectedCurrency: async () => {},
            loadingSettings,
          }),
        };
      }
      return requireProject(request.slice(2));
    },
  });

  runTranspiledInContext("components/settings/currency-selection-section.tsx", context, { jsx: true });
  return renderToStaticMarkup(React.createElement(context.exports.CurrencySelectionSection));
}

test("슬라이스 1: 설정 탭·알림 자동 분류 규칙·통화 선택은 영문/내부 용어를 제거하고 도메인 용어를 사용한다", async () => {
  // 1) 알림 자동 분류 규칙 (닫힘 + 열림 + 삭제 확인 대화상자)
  const closedRulesHtml = renderBankMemoRulesSection({ rules: [], loading: false, open: false });
  assert.match(closedRulesHtml, /알림 자동 분류 규칙/);
  assert.doesNotMatch(closedRulesHtml, /Customize/i);

  const sampleRule = { id: "rule-1", keyword: "grab", memo: "그랩", category: "교통" };
  // sheetOverrides index 7 = confirmingDelete
  const openRulesHtml = renderBankMemoRulesSection({
    rules: [sampleRule],
    loading: false,
    open: true,
    sheetOverrides: [undefined, undefined, undefined, undefined, undefined, undefined, undefined, sampleRule],
  });
  assert.match(openRulesHtml, /알림 자동 분류 규칙/);
  assert.doesNotMatch(openRulesHtml, /Customize/i);
  assert.match(openRulesHtml, /거래 기록/);

  // 2) 거래 기록 관리 + Excel 미리보기 (Supabase/APP_SESSION_SECRET/DB 미노출)
  const previewNoSupabase = {
    scope: "range",
    currency: "VND",
    from: "2026-12-01",
    to: "2026-12-03",
    canCommit: false,
    totalRows: 3,
    validRows: 3,
    errorRows: 0,
    existingRowsToReplace: 2,
    supabaseConfigured: false,
    commitAuthorizationConfigured: false,
    previewToken: null,
    errors: [],
  };
  const dbHtmlNoSupabase = renderDatabaseView({ excel: { preview: previewNoSupabase } });
  assert.match(dbHtmlNoSupabase, /거래 기록 관리/);
  assert.doesNotMatch(dbHtmlNoSupabase, /거래 데이터 관리/);
  assert.match(dbHtmlNoSupabase, /선택 기간 내역 교체/);
  assert.doesNotMatch(dbHtmlNoSupabase, /미리보기 내용으로 DB 반영/);
  assert.doesNotMatch(dbHtmlNoSupabase, /거래 데이터|Supabase|APP_SESSION_SECRET|\bDB\b|환경변수/);

  const previewNoAuth = {
    ...previewNoSupabase,
    supabaseConfigured: true,
    commitAuthorizationConfigured: false,
  };
  const dbHtmlNoAuth = renderDatabaseView({ excel: { preview: previewNoAuth } });
  assert.doesNotMatch(dbHtmlNoAuth, /APP_SESSION_SECRET|\bDB\b|Supabase|환경변수/);

  // 3) 통화 선택 로컬 테스트 안내에도 DB/QA 미노출
  const currencyLocalHtml = renderCurrencySelectionSection({ localQaMode: true, qaRatesSnapshot: false });
  assert.doesNotMatch(currencyLocalHtml, /\bDB\b|\bQA\b/);

  // 4) 메모 검색 hook: supabaseConfigured=false일 때 환경변수명 미노출
  const hooks = [];
  let hookIdx = 0;
  const searchContext = vm.createContext({
    exports: {},
    require: (request) => {
      if (request === "react") {
        return {
          useState: (initial) => {
            const slot = hookIdx++;
            if (!(slot in hooks)) hooks[slot] = typeof initial === "function" ? initial() : initial;
            return [hooks[slot], (val) => { hooks[slot] = typeof val === "function" ? val(hooks[slot]) : val; }];
          },
          useRef: (initial) => {
            const slot = hookIdx++;
            if (!(slot in hooks)) hooks[slot] = { current: initial };
            return hooks[slot];
          },
        };
      }
      if (request === "@/lib/client/db-excel-gateway") {
        return {
          searchTransactionsByMemo: async () => ({
            kind: "ok",
            result: { transactions: [], supabaseConfigured: false },
          }),
        };
      }
      return requireProject(request.slice(2));
    },
  });
  runTranspiledInContext("components/database/use-transaction-search.ts", searchContext);
  const runSearchHook = () => {
    hookIdx = 0;
    return searchContext.exports.useTransactionSearch({ selectedCurrency: "VND" });
  };
  let state = runSearchHook();
  state.setSearchQuery("쌀국수");
  state = runSearchHook();
  await state.handleSearch({ preventDefault() {} });
  state = runSearchHook();
  assert.equal(state.searchStatus.type, "error");
  assert.ok(state.searchStatus.message.length > 0);
  assert.doesNotMatch(state.searchStatus.message, /Supabase|환경변수|\bDB\b/);
});

test("슬라이스 2: 규칙 수정·삭제 버튼 44px+12px 간격, 통화 선택 버튼·옵션 44px, 기간 세그먼트 44px+aria-pressed를 충족한다", () => {
  // 1) 알림 자동 분류 규칙 목록: 수정·삭제 아이콘 버튼 44x44px (h-11 w-11) + 12px 이상 간격 (gap-3)
  const sampleRule = { id: "rule-1", keyword: "grab", memo: "그랩", category: "교통" };
  const rulesHtml = renderBankMemoRulesSection({ rules: [sampleRule], loading: false, open: true });
  const ruleRowMatch = rulesHtml.match(/<li\b[^>]*>[\s\S]*?grab 규칙 수정[\s\S]*?grab 규칙 삭제[\s\S]*?<\/li>/);
  assert.ok(ruleRowMatch, "규칙 행이 렌더링되어야 합니다");

  const editBtn = ruleRowMatch[0].match(/<button\b[^>]*aria-label="grab 규칙 수정"[^>]*>/);
  const deleteBtn = ruleRowMatch[0].match(/<button\b[^>]*aria-label="grab 규칙 삭제"[^>]*>/);
  assert.ok(editBtn && deleteBtn, "수정·삭제 아이콘 버튼이 렌더링되어야 합니다");
  assert.match(editBtn[0], /\bh-11\b/);
  assert.match(editBtn[0], /\bw-11\b/);
  assert.match(deleteBtn[0], /\bh-11\b/);
  assert.match(deleteBtn[0], /\bw-11\b/);
  assert.match(ruleRowMatch[0], /\bgap-3\b/, "수정·삭제 아이콘 버튼 사이에 12px(gap-3) 이상 간격이 있어야 합니다");

  // 2) 통화 선택: 수정·저장 버튼과 검색 결과 옵션 행 모두 최소 44px 높이
  const currencyHtml = renderCurrencySelectionSection({
    editingCurrency: true,
    currencySearchOpen: true,
  });
  const buttons = currencyHtml.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [];
  const toggleBtn = buttons.find((b) => b.includes(">취소<") || b.includes(">수정<"));
  const saveBtn = buttons.find((b) => b.includes(">저장<"));
  assert.ok(toggleBtn && saveBtn, "통화 선택 수정/취소·저장 버튼이 있어야 합니다");
  assert.match(toggleBtn, /\b(h-11|min-h-11)\b/);
  assert.match(saveBtn, /\b(h-11|min-h-11)\b/);

  const optionBtns = buttons.filter((b) => b.includes('role="option"'));
  assert.ok(optionBtns.length >= 2, "통화 검색 결과 옵션 행이 렌더링되어야 합니다");
  for (const opt of optionBtns) {
    assert.match(opt, /\b(h-11|min-h-11)\b/, "통화 검색 결과 옵션 행은 최소 44px 높이여야 합니다");
  }

  // 3) 조회 기간 세그먼트 버튼: 44px 높이 + aria-pressed
  const allScopeHtml = renderDatabaseView({ excel: { scope: "all" } });
  const allButtons = allScopeHtml.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [];
  const allBtn = allButtons.find((b) => b.includes("전체 기간"));
  const rangeBtn = allButtons.find((b) => b.includes("특정 기간"));
  assert.ok(allBtn && rangeBtn, "기간 세그먼트 버튼이 있어야 합니다");
  assert.match(allBtn, /\b(h-11|min-h-11)\b/);
  assert.match(rangeBtn, /\b(h-11|min-h-11)\b/);
  assert.match(allBtn, /aria-pressed="true"/);
  assert.match(rangeBtn, /aria-pressed="false"/);
  assert.match(allScopeHtml, /file:h-11/, "파일 선택 버튼도 44px 높이여야 합니다");

  const rangeScopeHtml = renderDatabaseView({ excel: { scope: "range" } });
  const rangeButtons = rangeScopeHtml.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [];
  assert.match(rangeButtons.find((b) => b.includes("전체 기간")) ?? "", /aria-pressed="false"/);
  assert.match(rangeButtons.find((b) => b.includes("특정 기간")) ?? "", /aria-pressed="true"/);
});

test("슬라이스 3: 메모 검색 결과 금액과 Excel 미리보기 지표에 tabular-nums가 적용되고 9px·10px 폰트가 없다", () => {
  const sampleTx = {
    id: "tx-1",
    spentDate: "2026-12-03",
    category: "식비",
    amountVnd: "50000",
    amountKrw: "2750",
    inputCurrency: "VND",
    inputAmount: "50000",
    vndToKrw: "0.055",
    memo: "쌀국수 점심",
  };
  const preview = {
    scope: "all",
    currency: "VND",
    from: null,
    to: null,
    canCommit: true,
    totalRows: 120,
    validRows: 118,
    errorRows: 2,
    existingRowsToReplace: 95,
    supabaseConfigured: true,
    commitAuthorizationConfigured: true,
    previewToken: "signed-token-abc",
    errors: [{ row: 4, column: "amount", message: "금액 오류" }],
  };

  const dbHtml = renderDatabaseView({
    search: { searchQuery: "쌀국수", searchSubmitted: true, searchResults: [sampleTx] },
    excel: { preview },
  });

  // 메모 검색 결과 금액 영역에 tabular-nums
  const amountBlock = dbHtml.match(/<div[^>]*text-right[^>]*>[\s\S]*?50,000 VND[\s\S]*?2,750 KRW[\s\S]*?<\/div>/);
  assert.ok(amountBlock, "메모 검색 결과 금액 영역이 렌더링되어야 합니다");
  assert.match(amountBlock[0], /\btabular-nums\b/, "메모 검색 결과 금액에 tabular-nums가 있어야 합니다");

  // Excel 업로드 미리보기 지표 4개에 tabular-nums
  for (const [label, value] of [["총 행", "120"], ["유효 행", "118"], ["오류 행", "2"], ["삭제 예정", "95"]]) {
    const metricBlock = dbHtml.match(new RegExp(`>${label}<\\/p><p[^>]*>${value}<\\/p>`));
    assert.ok(metricBlock, `${label} 지표가 렌더링되어야 합니다`);
    assert.match(metricBlock[0], /\btabular-nums\b/, `${label} 지표 값에 tabular-nums가 있어야 합니다`);
  }

  // 알림 규칙 배지·통화 환율에도 tabular-nums
  const rulesHtml = renderBankMemoRulesSection({
    rules: [{ id: "r1", keyword: "grab", memo: "그랩", category: "교통" }],
    loading: false,
    open: true,
  });
  const badgeMatch = rulesHtml.match(/<span[^>]*rounded-full[^>]*>[\s\S]*?1개<\/span>/);
  assert.ok(badgeMatch, "규칙 개수 배지가 렌더링되어야 합니다");
  assert.match(badgeMatch[0], /\btabular-nums\b/);

  const currencyHtml = renderCurrencySelectionSection({ editingCurrency: true, currencySearchOpen: true });
  assert.match(currencyHtml, /\btabular-nums\b/);

  // 9px/10px 이하 초소형 폰트 금지
  const TINY_FONT = /text-\[(?:[0-9]|10)px\]/;
  assert.doesNotMatch(dbHtml, TINY_FONT);
  assert.doesNotMatch(rulesHtml, TINY_FONT);
  assert.doesNotMatch(currencyHtml, TINY_FONT);
});

const FORBIDDEN_LIGHT_HARDCODES =
  /(?:^|[\s":])(bg-white|bg-slate-\d+|bg-red-\d+|bg-emerald-\d+|bg-amber-\d+|text-slate-\d+|text-red-\d+|text-emerald-\d+|text-amber-\d+|text-white|border-slate-\d+|border-red-\d+)(?=[\s":])/;

test("슬라이스 4: 설정 탭·통화 선택·알림 자동 분류 규칙 시트 전체가 시맨틱 다크 토큰과 focus-visible 링을 사용하고 Excel 확인 흐름을 유지한다", () => {
  const sampleTx = {
    id: "tx-1",
    spentDate: "2026-12-03",
    category: "식비",
    amountVnd: "50000",
    amountKrw: "2750",
    inputCurrency: "VND",
    inputAmount: "50000",
    vndToKrw: "0.055",
    memo: "쌀국수",
  };
  const samplePreviewCanCommit = {
    scope: "range",
    currency: "VND",
    from: "2026-12-01",
    to: "2026-12-03",
    canCommit: true,
    totalRows: 5,
    validRows: 5,
    errorRows: 0,
    existingRowsToReplace: 3,
    supabaseConfigured: true,
    commitAuthorizationConfigured: true,
    previewToken: "signed-token-123",
    errors: [{ row: 2, column: "amount", message: "테스트 경고" }],
  };
  const samplePreviewBlocked = {
    ...samplePreviewCanCommit,
    canCommit: false,
    previewToken: null,
  };

  // 1) DatabaseView (검색 결과 + 기간 입력 + rangeError + preview 반영 가능/확인 필요 + 검색 중/빈 결과)
  const dbHtmlActive = renderDatabaseView({
    search: {
      searchQuery: "쌀국수",
      searchSubmitted: true,
      searchResults: [sampleTx],
      searching: true,
    },
    excel: {
      scope: "range",
      rangeError: "시작일은 종료일보다 늦을 수 없습니다.",
      preview: samplePreviewCanCommit,
      confirmed: false,
      canCommit: false,
    },
  });
  const dbHtmlEmpty = renderDatabaseView({
    search: {
      searchQuery: "없는메모",
      searchSubmitted: true,
      searchResults: [],
      searching: false,
    },
    excel: {
      scope: "all",
      preview: samplePreviewBlocked,
      confirmed: false,
      canCommit: false,
    },
  });

  for (const [label, html] of [
    ["DatabaseView(active)", dbHtmlActive],
    ["DatabaseView(empty)", dbHtmlEmpty],
  ]) {
    assert.doesNotMatch(html, FORBIDDEN_LIGHT_HARDCODES, `${label}: 하드코딩 라이트 색이 남아 있지 않아야 합니다`);
    assert.match(html, /var\(--foreground\)/, `${label}: --foreground 시맨틱 토큰을 사용해야 합니다`);
    assert.match(html, /var\(--surface\)/, `${label}: --surface 시맨틱 토큰을 사용해야 합니다`);
    assert.match(html, /var\(--surface-subtle\)/, `${label}: --surface-subtle 시맨틱 토큰을 사용해야 합니다`);
    assert.match(html, /var\(--border\)/, `${label}: --border 시맨틱 토큰을 사용해야 합니다`);
    assert.match(html, /var\(--focus-ring\)/, `${label}: --focus-ring 시맨틱 토큰을 사용해야 합니다`);

    const inputs = html.match(/<input\b[^>]*>/g) ?? [];
    assert.ok(inputs.length >= 2, `${label}: 입력 요소가 렌더링되어야 합니다`);
    for (const inputTag of inputs) {
      assert.match(inputTag, /focus-visible:ring-2/, `${label}: 모든 input에 focus-visible:ring-2가 있어야 합니다 (${inputTag})`);
      assert.match(inputTag, /var\(--focus-ring\)/, `${label}: 모든 input에 --focus-ring이 있어야 합니다 (${inputTag})`);
    }
  }
  assert.match(dbHtmlActive, /var\(--success-bg\)/);
  assert.match(dbHtmlActive, /var\(--success-fg\)/);
  assert.match(dbHtmlActive, /var\(--danger-fg\)/);
  assert.match(dbHtmlEmpty, /var\(--warning-bg\)/);
  assert.match(dbHtmlEmpty, /var\(--warning-fg\)/);

  // Excel 미리보기 → 사용자 확인 체크박스 → 반영 버튼 활성화 흐름 확인
  const checkboxUnconfirmed = dbHtmlActive.match(/<input\b[^>]*type="checkbox"[^>]*>/);
  assert.ok(checkboxUnconfirmed, "미리보기 확인 체크박스가 있어야 합니다");
  assert.doesNotMatch(checkboxUnconfirmed[0], /\sdisabled(?:=""|[\s>])/, "canCommit=true일 때 체크박스가 활성화되어야 합니다");
  const commitBtnDisabled = (dbHtmlActive.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [])
    .find((b) => b.includes("선택 기간 내역 교체"));
  assert.ok(commitBtnDisabled, "선택 기간 내역 교체 버튼이 있어야 합니다");
  assert.match(commitBtnDisabled, /\sdisabled(?:=""|[\s>])/, "확인 체크 전에는 교체 버튼이 비활성화되어야 합니다");

  const dbHtmlReady = renderDatabaseView({
    excel: {
      scope: "range",
      preview: samplePreviewCanCommit,
      confirmed: true,
      canCommit: true,
    },
  });
  const commitBtnEnabled = (dbHtmlReady.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [])
    .find((b) => b.includes("선택 기간 내역 교체"));
  assert.ok(commitBtnEnabled);
  assert.doesNotMatch(commitBtnEnabled, /\sdisabled(?:=""|[\s>])/, "확인 체크 + 서명 토큰이 있으면 교체 버튼이 활성화되어야 합니다");

  // 2) BankMemoRulesSection (닫힘 로딩/오류/정상 + 시트 열림: 목록/인라인 수정/빈 상태)
  const sampleRule = { id: "rule-1", keyword: "grab", memo: "그랩", category: "교통" };
  const sampleRule2 = { id: "rule-2", keyword: "shopee", memo: "쇼피", category: "생활" };
  const rulesLoadingHtml = renderBankMemoRulesSection({ rules: [], loading: true, open: true });
  const rulesErrorHtml = renderBankMemoRulesSection({ rules: [], loading: false, loadError: "불러오기 실패", open: false });
  const rulesEmptyHtml = renderBankMemoRulesSection({ rules: [], loading: false, open: true });
  // sheetOverrides index 5 = edit
  const rulesListAndEditHtml = renderBankMemoRulesSection({
    rules: [sampleRule, sampleRule2],
    loading: false,
    open: true,
    sheetOverrides: [undefined, undefined, undefined, undefined, undefined, { id: "rule-1", keyword: "grab", memo: "그랩", category: "교통" }],
  });

  for (const [label, html] of [
    ["BankMemoRules(loading)", rulesLoadingHtml],
    ["BankMemoRules(error)", rulesErrorHtml],
    ["BankMemoRules(empty)", rulesEmptyHtml],
    ["BankMemoRules(list+edit)", rulesListAndEditHtml],
  ]) {
    assert.doesNotMatch(html, FORBIDDEN_LIGHT_HARDCODES, `${label}: 하드코딩 라이트 색이 남아 있지 않아야 합니다`);
    assert.match(html, /var\(--focus-ring\)/, `${label}: --focus-ring 시맨틱 토큰을 사용해야 합니다`);
  }
  assert.match(rulesErrorHtml, /var\(--danger-fg\)/);
  assert.match(rulesListAndEditHtml, /var\(--danger-bg\)/);
  assert.match(rulesListAndEditHtml, /var\(--danger-fg\)/);

  const ruleInputs = rulesListAndEditHtml.match(/<input\b[^>]*>/g) ?? [];
  assert.ok(ruleInputs.length >= 4, "추가 폼 2칸 + 인라인 수정 폼 2칸이 렌더링되어야 합니다");
  for (const inputTag of ruleInputs) {
    assert.match(inputTag, /focus-visible:ring-2/, `알림 규칙 input에 focus-visible:ring-2가 있어야 합니다 (${inputTag})`);
    assert.match(inputTag, /var\(--focus-ring\)/, `알림 규칙 input에 --focus-ring이 있어야 합니다 (${inputTag})`);
  }
  const editIconBtn = rulesListAndEditHtml.match(/<button\b[^>]*aria-label="shopee 규칙 수정"[^>]*>/);
  const deleteIconBtn = rulesListAndEditHtml.match(/<button\b[^>]*aria-label="shopee 규칙 삭제"[^>]*>/);
  assert.ok(editIconBtn && deleteIconBtn);
  assert.match(editIconBtn[0], /focus-visible:ring-2/);
  assert.match(deleteIconBtn[0], /focus-visible:ring-2/);

  // 3) CurrencySelectionSection (기본 + 수정/검색 목록 열림 + 빈 검색 결과 + 저장 중)
  const currencyDefaultHtml = renderCurrencySelectionSection({
    editingCurrency: false,
    localQaMode: true,
  });
  const currencyEditingHtml = renderCurrencySelectionSection({
    editingCurrency: true,
    currencySearchOpen: true,
    currencySaving: true,
  });
  const currencyNoMatchHtml = renderCurrencySelectionSection({
    editingCurrency: true,
    currencySearchOpen: true,
    currencySearch: "zzzzz",
  });

  for (const [label, html] of [
    ["CurrencySelection(default)", currencyDefaultHtml],
    ["CurrencySelection(editing)", currencyEditingHtml],
    ["CurrencySelection(noMatch)", currencyNoMatchHtml],
  ]) {
    assert.doesNotMatch(html, FORBIDDEN_LIGHT_HARDCODES, `${label}: 하드코딩 라이트 색이 남아 있지 않아야 합니다`);
    assert.match(html, /var\(--foreground\)/);
    assert.match(html, /var\(--border\)/);
    assert.match(html, /var\(--focus-ring\)/);
  }
  const currencyButtons = currencyEditingHtml.match(/<button\b[^>]*>/g) ?? [];
  assert.ok(currencyButtons.length >= 4, "취소·저장 버튼 + 검색 옵션 버튼이 렌더링되어야 합니다");
  for (const btnTag of currencyButtons) {
    assert.match(btnTag, /focus-visible:ring-2/, `통화 선택 버튼에 focus-visible:ring-2가 있어야 합니다 (${btnTag})`);
    assert.match(btnTag, /var\(--focus-ring\)/, `통화 선택 버튼에 --focus-ring이 있어야 합니다 (${btnTag})`);
  }
});
