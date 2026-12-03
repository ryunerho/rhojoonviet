/* eslint-disable @typescript-eslint/no-require-imports */

const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const { requireProject, runTranspiledInContext, test, vm } = require("./harness.cjs");

const FORBIDDEN_HARDCODED_COLORS =
  /(?:^|[\s":])(bg-white|bg-slate-\d+|text-slate-\d+|border-slate-\d+|bg-emerald-\d+|text-emerald-\d+|border-emerald-\d+|bg-red-\d+|text-red-\d+|border-red-\d+)(?=[\s"/]|$)/;

const FORBIDDEN_TINY_FONTS = /\btext-\[(?:9|10)px\]/;

function collectElements(node, result = []) {
  if (Array.isArray(node)) {
    for (const child of node) collectElements(child, result);
    return result;
  }
  if (!node || typeof node !== "object") return result;
  result.push(node);
  if (node.props && node.props.children !== undefined) {
    collectElements(node.props.children, result);
  }
  return result;
}

function renderCalculatorInputTree(props) {
  const refs = [];
  let refIndex = 0;
  const context = vm.createContext({
    exports: {},
    Date,
    Math,
    require: (request) => {
      if (request === "react") {
        return {
          useId: () => "calc-copy-hint",
          useRef: (initial) => {
            const slot = refIndex++;
            if (!(slot in refs)) refs[slot] = { current: initial };
            return refs[slot];
          },
        };
      }
      if (request === "react/jsx-runtime") return require(request);
      if (request === "lucide-react") return { X: "svg-x", Copy: "svg-copy" };
      if (request.startsWith("@/")) return requireProject(request.slice(2));
      return require(request);
    },
  });
  runTranspiledInContext("components/forms/calculator-amount-input.tsx", context, { jsx: true });
  return {
    render: (nextProps = props) => {
      refIndex = 0;
      const root = context.exports.CalculatorAmountInput(nextProps);
      return { root, elements: collectElements(root) };
    },
  };
}

test("CalculatorAmountInput은 읽기 전용 환산 금액에 44px 복사 버튼을 제공하고 더블클릭·더블탭 복사 및 다크 토큰·tabular-nums를 유지한다", () => {
  const { CalculatorAmountInput } = requireProject("components/forms/calculator-amount-input.tsx");

  // 1. 읽기 전용 + 값이 있을 때: 44px 복사 버튼(aria-label, focus-visible) 노출, tabular-nums, 시맨틱 토큰
  const readOnlyWithValueHtml = renderToStaticMarkup(
    React.createElement(CalculatorAmountInput, {
      value: "52,000",
      readOnly: true,
      label: "VND 환산 KRW 금액",
      onChange: () => {},
      onCopy: () => {},
    }),
  );

  const copyBtnMatch = readOnlyWithValueHtml.match(/<button[^>]*data-calculator-copy[^>]*>/);
  assert.ok(copyBtnMatch, "읽기 전용 값이 있을 때 복사 버튼이 렌더링되어야 합니다");
  assert.match(copyBtnMatch[0], /\b(?:h-11|min-h-11)\b/, "복사 버튼 높이는 최소 44px(h-11/min-h-11)이어야 합니다");
  assert.match(copyBtnMatch[0], /aria-label="[^"]*복사[^"]*"/, "복사 버튼에 스크린 리더용 aria-label이 있어야 합니다");
  assert.match(copyBtnMatch[0], /focus-visible:ring-2/, "복사 버튼에 focus-visible 링이 있어야 합니다");

  const inputMatch = readOnlyWithValueHtml.match(/<input[^>]*>/);
  assert.ok(inputMatch, "입력 요소가 렌더링되어야 합니다");
  assert.match(inputMatch[0], /\btabular-nums\b/, "환산 금액 입력창에 tabular-nums가 적용되어야 합니다");
  assert.match(inputMatch[0], /focus-visible:ring-2/, "입력창에 focus-visible 링이 있어야 합니다");
  assert.match(inputMatch[0], /\bpr-11\b/, "복사 버튼과 숫자가 겹치지 않도록 우측 패딩(pr-11)이 있어야 합니다");
  assert.doesNotMatch(readOnlyWithValueHtml, FORBIDDEN_HARDCODED_COLORS, "하드코딩 라이트 색상을 제거해야 합니다");
  assert.doesNotMatch(readOnlyWithValueHtml, FORBIDDEN_TINY_FONTS, "9px/10px 폰트를 사용하지 않아야 합니다");

  // 2. 읽기 전용 + 빈 값: 복사 버튼 미노출
  const readOnlyEmptyHtml = renderToStaticMarkup(
    React.createElement(CalculatorAmountInput, {
      value: "",
      readOnly: true,
      label: "VND 환산 KRW 금액",
      onChange: () => {},
      onCopy: () => {},
    }),
  );
  assert.doesNotMatch(readOnlyEmptyHtml, /data-calculator-copy/, "값이 비어 있으면 복사 버튼을 숨겨야 합니다");

  // 3. 입력 가능 상태 + 값 있음: 복사 버튼 미노출, 지우기 버튼(focus-visible) 노출, 시맨틱 토큰
  const editableHtml = renderToStaticMarkup(
    React.createElement(CalculatorAmountInput, {
      value: "1,000,000",
      readOnly: false,
      label: "VND 금액",
      onChange: () => {},
      onCopy: () => {},
      onClear: () => {},
    }),
  );
  assert.doesNotMatch(editableHtml, /data-calculator-copy/, "입력 중인 칸에는 복사 버튼을 숨겨야 합니다");
  const clearBtnMatch = editableHtml.match(/<button[^>]*data-calculator-clear[^>]*>/);
  assert.ok(clearBtnMatch, "입력 중인 칸에 지우기 버튼이 있어야 합니다");
  assert.match(clearBtnMatch[0], /focus-visible:ring-2/, "지우기 버튼에 focus-visible 링이 있어야 합니다");
  assert.doesNotMatch(editableHtml, FORBIDDEN_HARDCODED_COLORS, "입력 가능 상태에도 하드코딩 라이트 색상이 없어야 합니다");

  // 4. 인터랙션: 단일 탭/키보드 클릭 복사 + 기존 더블클릭·더블탭 복사 모두 동작
  const copied = [];
  const harness = renderCalculatorInputTree({
    value: "52,000",
    readOnly: true,
    label: "VND 환산 KRW 금액",
    onChange: () => {},
    onCopy: (val) => copied.push(val),
  });
  const { elements } = harness.render();
  const copyButton = elements.find((el) => el.type === "button" && el.props["data-calculator-copy"] !== undefined);
  assert.ok(copyButton, "복사 버튼 엘리먼트를 찾을 수 있어야 합니다");
  copyButton.props.onClick();
  assert.deepEqual(copied, ["52,000"], "복사 버튼 클릭 시 금액이 복사되어야 합니다");

  const inputEl = elements.find((el) => el.type === "input");
  assert.ok(inputEl, "input 엘리먼트를 찾을 수 있어야 합니다");
  let prevented = false;
  inputEl.props.onDoubleClick({ preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  assert.deepEqual(copied, ["52,000", "52,000"], "기존 더블클릭 복사도 유지되어야 합니다");

  // 기존 더블탭 복사 유지
  inputEl.props.onTouchStart({ touches: [{ clientX: 100, clientY: 100 }] });
  inputEl.props.onTouchEnd({ touches: [], changedTouches: [{ clientX: 100, clientY: 100 }] });
  inputEl.props.onTouchStart({ touches: [{ clientX: 102, clientY: 101 }] });
  inputEl.props.onTouchEnd({ touches: [], changedTouches: [{ clientX: 102, clientY: 101 }] });
  assert.deepEqual(copied, ["52,000", "52,000", "52,000"], "기존 더블탭 복사도 유지되어야 합니다");
});

function renderExchangeCalculatorHtml(hookOverrides = {}) {
  const defaultHookState = {
    activeCurrency: "VND",
    hasRefreshDraft: true,
    currentRate: "5.54",
    displayUsdRate: "1,450.25",
    displaySelectedRate: "5.54",
    exchangeGainLoss: { type: "gain", display: "+10,000" },
    expectedRate: "5.64",
    formattedAmountUsd: "38.20",
    formattedAmountSelected: "1,000,000",
    formattedFxAmount: "1,000,000",
    formattedAmountKrw: "55,400",
    handleCurrentRateChange: () => {},
    handleExpectedRateChange: () => {},
    handleFxAmountChange: () => {},
    handleUsdChange: () => {},
    handleKrwChange: () => {},
    handleSelectedChange: () => {},
    clearLinkedAmounts: () => {},
    loadingRates: false,
    refreshingRates: false,
    refreshRates: async () => true,
    usdRateStatus: "정상",
    selectedRateStatus: "정상",
    selectedCurrency: "VND",
    ...hookOverrides,
  };

  const context = vm.createContext({
    exports: {},
    setTimeout,
    clearTimeout,
    navigator: { clipboard: { writeText: async () => {} } },
    require: (request) => {
      if (request === "react") return React;
      if (request === "react/jsx-runtime") return require(request);
      if (request === "lucide-react") return require("lucide-react");
      if (request === "@/components/forms/use-exchange-calculator") {
        return { useExchangeCalculator: () => defaultHookState };
      }
      if (request === "@/components/forms/account-balance-card") {
        return { AccountBalanceCard: () => null };
      }
      if (request === "@/components/settings/currency-selection-section") {
        return { CurrencySelectionSection: () => null };
      }
      if (request.startsWith("@/")) return requireProject(request.slice(2));
      return require(request);
    },
  });

  runTranspiledInContext("components/forms/exchange-calculator.tsx", context, { jsx: true });
  return renderToStaticMarkup(React.createElement(context.exports.ExchangeCalculator));
}

test("ExchangeCalculator는 고정 폭 없는 환율 상태 카드·D-010 준수·전체 tabular-nums·다크 토큰·focus-visible 링을 적용한다", () => {
  const normalHtml = renderExchangeCalculatorHtml();

  // 1. 환율 상태 카드 고정 폭 제거 및 줄바꿈/유연한 그리드 적용
  assert.doesNotMatch(normalHtml, /\bw-48\b/, "환율 상태 카드의 고정 폭 w-48을 제거해야 합니다");
  assert.doesNotMatch(normalHtml, /grid-cols-\[3rem_1fr_3\.25rem\]/, "고정 rem 열 정의를 제거해야 합니다");
  assert.match(normalHtml, /flex-wrap/, "200% 글꼴 확대 시 자연스럽게 줄바꿈되도록 flex-wrap이 있어야 합니다");
  assert.match(normalHtml, /grid-cols-\[auto_minmax\(0,1fr\)_auto\]/, "통화·환율·상태 배지가 유연하게 배치되어야 합니다");

  // 2. D-010 준수: 환율 출처·고시 시각·조회 시각·고시 단위 미표시
  assert.doesNotMatch(normalHtml, /출처|고시|조회 시각|기준 시각|100 VND|1 USD/, "D-010: 환율 출처·시각·고시 단위를 표시하지 않아야 합니다");

  // 3. 환율 새로고침 버튼: 44px 터치 영역 + 시맨틱 토큰 + focus-visible 링
  const refreshBtnMatch = normalHtml.match(/<button[^>]*aria-label="환율 새로고침"[^>]*>/);
  assert.ok(refreshBtnMatch, "환율 새로고침 버튼이 있어야 합니다");
  assert.match(refreshBtnMatch[0], /before:-inset-2/, "환율 새로고침 버튼은 44px 터치 영역을 유지해야 합니다");
  assert.match(refreshBtnMatch[0], /focus-visible:ring-2/, "환율 새로고침 버튼에 focus-visible 링이 있어야 합니다");

  // 4. 환산 결과(읽기 전용 KRW·USD)에 복사 버튼이 함께 렌더링됨
  const copyButtons = normalHtml.match(/<button[^>]*data-calculator-copy[^>]*>/g) ?? [];
  assert.ok(copyButtons.length >= 2, "활성 통화가 VND일 때 환산된 KRW·USD 칸에 복사 버튼이 노출되어야 합니다");

  // 5. 모든 <input>에 tabular-nums + focus-visible 링 적용
  const inputs = normalHtml.match(/<input[^>]*>/g) ?? [];
  assert.ok(inputs.length >= 8, "환율 계산·환차익 입력/결과 필드가 모두 렌더링되어야 합니다");
  for (const inputTag of inputs) {
    assert.match(inputTag, /\btabular-nums\b/, `입력/결과 금액 필드에 tabular-nums가 누락되었습니다: ${inputTag}`);
    assert.match(inputTag, /focus-visible:ring-2/, `입력/결과 필드에 focus-visible 링이 누락되었습니다: ${inputTag}`);
  }

  // 6. 환차익(gain) 시맨틱 토큰 + 하드코딩 색상 및 9px/10px 폰트 전면 금지
  assert.match(normalHtml, /bg-\[var\(--success-bg\)\]/, "환차익 결과는 --success-bg 시맨틱 토큰을 써야 합니다");
  assert.match(normalHtml, /text-\[var\(--success-fg\)\]/, "환차익 결과는 --success-fg 시맨틱 토큰을 써야 합니다");
  assert.doesNotMatch(normalHtml, FORBIDDEN_HARDCODED_COLORS, "정상 상태에서 하드코딩 라이트 색상이 없어야 합니다");
  assert.doesNotMatch(normalHtml, FORBIDDEN_TINY_FONTS, "9px/10px 폰트를 사용하지 않아야 합니다");

  // 7. 긴 환율 문자열 + 이상 상태 + 환차손(loss) 검증
  const abnormalLossHtml = renderExchangeCalculatorHtml({
    displaySelectedRate: "12,345.6789",
    displayUsdRate: "98,765.4321",
    selectedRateStatus: "이상",
    usdRateStatus: "이상",
    exchangeGainLoss: { type: "loss", display: "-5,000" },
  });
  assert.match(abnormalLossHtml, /12,345\.6789/, "긴 환율 문자열이 그대로 표시되어야 합니다");
  assert.match(abnormalLossHtml, /이상/, "이상 상태 배지가 표시되어야 합니다");
  assert.match(abnormalLossHtml, /bg-\[var\(--danger-bg\)\]/, "이상/환차손 상태는 --danger-bg 토큰을 써야 합니다");
  assert.match(abnormalLossHtml, /text-\[var\(--danger-fg\)\]/, "이상/환차손 상태는 --danger-fg 토큰을 써야 합니다");
  assert.doesNotMatch(abnormalLossHtml, FORBIDDEN_HARDCODED_COLORS, "이상/환차손 상태에서도 하드코딩 색상이 없어야 합니다");

  // 8. 로딩(대기) + 중립(neutral) 상태 검증
  const loadingNeutralHtml = renderExchangeCalculatorHtml({
    loadingRates: true,
    exchangeGainLoss: { type: "neutral", display: "0" },
  });
  assert.match(loadingNeutralHtml, /대기/, "로딩 중 대기 배지가 표시되어야 합니다");
  assert.match(loadingNeutralHtml, /bg-\[var\(--neutral-bg\)\]/, "대기 상태 배지는 --neutral-bg 토큰을 써야 합니다");
  assert.match(loadingNeutralHtml, /bg-\[var\(--surface-subtle\)\]/, "중립 환차익/손 결과는 --surface-subtle 토큰을 써야 합니다");
  assert.doesNotMatch(loadingNeutralHtml, FORBIDDEN_HARDCODED_COLORS, "로딩/중립 상태에서도 하드코딩 색상이 없어야 합니다");
});

function renderAccountBalanceHtml({ state, openDialog = false } = {}) {
  const balanceState = state ?? {
    status: "ready",
    configured: true,
    formatted: "15,000,000 VND",
    balanceVnd: "15000000",
  };
  let openHookConsumed = false;
  const wrappedReact = {
    ...React,
    useState: (initial) => {
      if (openDialog && !openHookConsumed && initial === false) {
        openHookConsumed = true;
        return React.useState(true);
      }
      return React.useState(initial);
    },
  };

  const context = vm.createContext({
    exports: {},
    require: (request) => {
      if (request === "react") return wrappedReact;
      if (request === "react/jsx-runtime") return require(request);
      if (request === "@/components/forms/use-account-balance") {
        return { useAccountBalance: () => ({ state: balanceState, submit: async () => null }) };
      }
      if (request.startsWith("@/")) return requireProject(request.slice(2));
      return require(request);
    },
  });

  runTranspiledInContext("components/forms/account-balance-card.tsx", context, { jsx: true });
  return renderToStaticMarkup(React.createElement(context.exports.AccountBalanceCard));
}

test("AccountBalanceCard와 수정 대화상자는 tabular-nums·시맨틱 다크/고대비 토큰·focus-visible 링을 적용하고 잔고 로직(D-030)을 유지한다", () => {
  // 1. 카드 정상 상태
  const readyHtml = renderAccountBalanceHtml();
  assert.match(readyHtml, /15,000,000 VND/);
  assert.match(readyHtml, /\btabular-nums\b/, "계좌 잔고 금액에 tabular-nums가 적용되어야 합니다");
  assert.match(readyHtml, /bg-\[var\(--surface\)\]/, "계좌 잔고 카드는 --surface 토큰을 써야 합니다");
  assert.match(readyHtml, /border-\[var\(--border\)\]/, "계좌 잔고 카드는 --border 토큰을 써야 합니다");
  const editBtnMatch = readyHtml.match(/<button[^>]*>수정<\/button>/);
  assert.ok(editBtnMatch, "수정 버튼이 렌더링되어야 합니다");
  assert.match(editBtnMatch[0], /focus-visible:ring-2/, "수정 버튼에 focus-visible 링이 있어야 합니다");
  assert.doesNotMatch(readyHtml, FORBIDDEN_HARDCODED_COLORS, "계좌 잔고 카드에 하드코딩 라이트 색상이 없어야 합니다");
  assert.doesNotMatch(readyHtml, FORBIDDEN_TINY_FONTS, "9px/10px 폰트를 사용하지 않아야 합니다");

  // 2. 카드 오류 상태
  const errorHtml = renderAccountBalanceHtml({
    state: { status: "error", message: "잔고를 불러오지 못했습니다." },
  });
  assert.match(errorHtml, /불러오기 실패/);
  assert.match(errorHtml, /text-\[var\(--danger-fg\)\]/, "잔고 오류 문구는 --danger-fg 토큰을 써야 합니다");
  assert.doesNotMatch(errorHtml, FORBIDDEN_HARDCODED_COLORS, "오류 상태에서도 하드코딩 색상이 없어야 합니다");

  // 3. 수정 대화상자 열림 상태
  const dialogHtml = renderAccountBalanceHtml({ openDialog: true });
  assert.match(dialogHtml, /role="dialog"/, "계좌 잔고 수정 대화상자가 열려야 합니다");
  assert.match(dialogHtml, /더할 금액/);
  assert.match(dialogHtml, /뺄 금액/);
  assert.match(dialogHtml, /ring-1 ring-\[var\(--border\)\]/, "모달 카드에 다크/고대비 경계 링이 있어야 합니다");
  assert.match(dialogHtml, /focus-within:ring-2/, "잔고 입력 래퍼에 포커스 링이 있어야 합니다");

  const dialogInputs = dialogHtml.match(/<input[^>]*>/g) ?? [];
  assert.equal(dialogInputs.length, 3, "대화상자에 잔고·더할 금액·뺄 금액 3개 입력창이 있어야 합니다");
  for (const inputTag of dialogInputs) {
    assert.match(inputTag, /\btabular-nums\b/, `대화상자 금액 입력창에 tabular-nums가 누락되었습니다: ${inputTag}`);
  }

  const cancelBtnMatch = dialogHtml.match(/<button[^>]*>취소<\/button>/);
  assert.ok(cancelBtnMatch, "대화상자에 취소 버튼이 있어야 합니다");
  assert.match(cancelBtnMatch[0], /\bh-11\b/, "취소 버튼 높이는 44px(h-11)이어야 합니다");
  assert.match(cancelBtnMatch[0], /bg-\[var\(--surface-subtle\)\]/, "취소 버튼은 --surface-subtle 토큰을 써야 합니다");
  assert.match(cancelBtnMatch[0], /focus-visible:ring-2/, "취소 버튼에 focus-visible 링이 있어야 합니다");

  const saveBtnMatch = dialogHtml.match(/<button[^>]*>저장<\/button>/);
  assert.ok(saveBtnMatch, "대화상자에 저장 버튼이 있어야 합니다");
  assert.match(saveBtnMatch[0], /focus-visible:ring-2/, "저장 버튼에 focus-visible 링이 있어야 합니다");

  assert.doesNotMatch(dialogHtml, FORBIDDEN_HARDCODED_COLORS, "계좌 잔고 수정 대화상자에 하드코딩 라이트 색상이 없어야 합니다");
  assert.doesNotMatch(dialogHtml, FORBIDDEN_TINY_FONTS, "대화상자에 9px/10px 폰트를 사용하지 않아야 합니다");

  // 4. D-030 계좌 잔고 편집 모드 판정 로직 불변 확인
  const { resolveBalanceEdit } = requireProject("lib/account-balance/amount.ts");
  assert.equal(
    resolveBalanceEdit({ balance: "15,000,000", initialBalance: "15,000,000", plus: "500,000", minus: "", configured: true }).mode,
    "add",
  );
  assert.equal(
    resolveBalanceEdit({ balance: "15,000,000", initialBalance: "15,000,000", plus: "", minus: "200,000", configured: true }).mode,
    "subtract",
  );
  assert.equal(
    resolveBalanceEdit({ balance: "16,000,000", initialBalance: "15,000,000", plus: "", minus: "", configured: true }).mode,
    "set",
  );
});
