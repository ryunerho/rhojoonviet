/* eslint-disable @typescript-eslint/no-require-imports */

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { renderToStaticMarkup } = require("react-dom/server");
const {
  monthlyTransaction,
  renderAnalyticsForQuery,
  requireProject,
  rootDir,
  test,
} = require("./harness.cjs");

const ALL_CATEGORIES = ["식비", "생활", "유흥", "깨비", "주거", "기타"];

function parseHex(hex) {
  assert.match(hex, /^#[0-9a-f]{6}$/i, `6자리 16진수 색이어야 합니다: ${hex}`);
  return {
    r: Number.parseInt(hex.slice(1, 3), 16),
    g: Number.parseInt(hex.slice(3, 5), 16),
    b: Number.parseInt(hex.slice(5, 7), 16),
  };
}

function relativeLuminance(hex) {
  const { r, g, b } = parseHex(hex);
  const linear = [r, g, b].map((channel) => {
    const s = channel / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(fgHex, bgHex) {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function createAllCategoryTransactions() {
  const amounts = [
    ["식비", "500000", "2800"],
    ["생활", "300000", "1680"],
    ["유흥", "200000", "1120"],
    ["깨비", "150000", "840"],
    ["주거", "400000", "2240"],
    ["기타", "100000", "560"],
  ];
  return amounts.map(([category, amountVnd, amountKrw], idx) => ({
    ...monthlyTransaction,
    id: `tx-${idx + 1}`,
    spentDate: `2026-10-0${idx + 1}`,
    category,
    amountVnd,
    amountKrw,
    inputCurrency: "VND",
    inputAmount: amountVnd,
    memo: `${category} 메모`,
  }));
}

function collectText(node) {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(collectText).join("");
  if (node.props?.children !== undefined) return collectText(node.props.children);
  return "";
}

test("분석 탭 6개 카테고리 배지와 파이 차트 라벨은 라이트·다크 표면 모두 WCAG 2.1 4.5:1 이상과 11px+ 크기를 충족한다", () => {
  const {
    CATEGORY_BADGE_TEXT_COLOR,
    CATEGORY_COLORS,
    CATEGORY_PIE_LABEL_COLORS,
    DARK_SURFACE_HEX,
    LIGHT_SURFACE_HEX,
    getContrastRatio,
  } = requireProject("lib/analytics/chart-colors.ts");

  assert.equal(CATEGORY_BADGE_TEXT_COLOR.toLowerCase(), "#1f2933");
  assert.equal(LIGHT_SURFACE_HEX.toLowerCase(), "#ffffff");
  assert.equal(DARK_SURFACE_HEX.toLowerCase(), "#161d24");

  // 1. 6개 카테고리 배지 명암비 수학적 검증 (4.57:1 ~ 10.32:1)
  const badgeRatios = ALL_CATEGORIES.map((category) => {
    const bg = CATEGORY_COLORS[category];
    const ratio = contrastRatio(CATEGORY_BADGE_TEXT_COLOR, bg);
    const moduleRatio = getContrastRatio(CATEGORY_BADGE_TEXT_COLOR, bg);
    assert.ok(Math.abs(ratio - moduleRatio) < 0.01, `${category} 명암비 계산기 일치`);
    assert.ok(
      ratio >= 4.5,
      `배지 ${category}(${bg}) 위 #1f2933 명암비 ${ratio.toFixed(2)}:1 < 4.5:1`,
    );
    return ratio;
  });
  assert.ok(Math.min(...badgeRatios) >= 4.57 - 0.01);
  assert.ok(Math.max(...badgeRatios) <= 10.33);

  // 2. 6개 카테고리 파이 차트 라벨 색의 라이트(#ffffff)·다크(#161d24) 표면 명암비 4.5:1+ 검증
  for (const category of ALL_CATEGORIES) {
    const entry = CATEGORY_PIE_LABEL_COLORS[category];
    assert.ok(entry, `${category} 라벨 색 매핑이 있어야 합니다`);
    const lightRatio = contrastRatio(entry.light, LIGHT_SURFACE_HEX);
    const darkRatio = contrastRatio(entry.dark, DARK_SURFACE_HEX);
    assert.ok(
      lightRatio >= 4.5,
      `파이 라벨 라이트 ${category}(${entry.light} on ${LIGHT_SURFACE_HEX}) ${lightRatio.toFixed(2)}:1 < 4.5:1`,
    );
    assert.ok(
      darkRatio >= 4.5,
      `파이 라벨 다크 ${category}(${entry.dark} on ${DARK_SURFACE_HEX}) ${darkRatio.toFixed(2)}:1 < 4.5:1`,
    );
    assert.ok(
      entry.className.includes(`text-[${entry.light}]`) && entry.className.includes(`dark:text-[${entry.dark}]`),
      `${category} className은 라이트·다크 색상을 모두 정적 Tailwind 클래스로 포함해야 합니다: ${entry.className}`,
    );
  }

  // 3. 실제 AnalyticsView 렌더 트리 검증
  const baseQuery = {
    loading: false,
    refreshing: false,
    hasData: true,
    supabaseConfigured: true,
    transactions: createAllCategoryTransactions(),
    error: "",
    errorKind: null,
    retry: () => {},
  };
  const view = renderAnalyticsForQuery(baseQuery);

  // 카테고리 목록 배지 6개: 배경은 기존 카테고리 색, 텍스트는 어두운 잉크 #1f2933
  const badges = view.nodes.filter(
    (node) => node.type === "span" && node.props?.style?.backgroundColor,
  );
  assert.equal(badges.length, 6, "6개 카테고리 배지가 렌더링되어야 합니다");
  for (const badge of badges) {
    const cls = badge.props.className || "";
    assert.doesNotMatch(cls, /\btext-white\b/, "카테고리 배지에 text-white를 쓰면 안 됩니다");
    assert.ok(
      cls.includes("text-[#1f2933]") || badge.props.style?.color?.toLowerCase() === "#1f2933",
      "카테고리 배지는 #1f2933 어두운 잉크를 사용해야 합니다",
    );
    const ratio = contrastRatio("#1f2933", badge.props.style.backgroundColor);
    assert.ok(ratio >= 4.5, `렌더된 배지 명암비 ${ratio.toFixed(2)}:1 < 4.5:1`);
  }

  // 파이 차트 라벨 6개: 11px+, 불투명 표면, 카테고리별 접근성 텍스트 색, 안전한 좌표 배치
  const pieLabels = view.nodes.filter(
    (node) => node.type === "span" && node.props?.style?.left && node.props?.style?.top,
  );
  assert.equal(pieLabels.length, 6, "기존 파이 차트 범례(6개 라벨)를 유지해야 합니다");
  for (const label of pieLabels) {
    const cls = label.props.className || "";
    const text = collectText(label);
    const category = ALL_CATEGORIES.find((cat) => text.startsWith(cat));
    assert.ok(category, `라벨에 카테고리 이름이 포함되어야 합니다: ${text}`);
    assert.match(cls, /\btext-\[11px\]|\btext-xs\b/, `파이 차트 라벨은 11px 이상이어야 합니다: ${cls}`);
    assert.doesNotMatch(cls, /\btext-\[(?:9|10)px\]/, `9px/10px 폰트를 쓰면 안 됩니다: ${cls}`);
    assert.doesNotMatch(cls, /\bbg-white\/90\b/, "반투명 bg-white/90 대신 불투명 표면을 써야 합니다");
    assert.match(cls, /bg-\[var\(--surface\)\]/, "라벨은 불투명 --surface 배경을 써야 합니다");
    assert.equal(label.props.style.color, undefined, "인라인 저대비 summary.color 텍스트 색을 쓰면 안 됩니다");
    const expected = CATEGORY_PIE_LABEL_COLORS[category];
    assert.ok(cls.includes(expected.className), `${category} 접근성 텍스트 클래스가 적용되어야 합니다`);
    const leftVal = Number.parseFloat(label.props.style.left);
    const topVal = Number.parseFloat(label.props.style.top);
    assert.ok(leftVal >= 8 && leftVal <= 92, `${category} left(${leftVal}%)가 안전 범위 밖입니다`);
    assert.ok(topVal >= 6 && topVal <= 94, `${category} top(${topVal}%)가 안전 범위 밖입니다`);
  }
});

test("파이 차트 SVG는 role=img와 전체 카테고리·비율 요약 aria-label을 제공하고 시각 라벨은 aria-hidden=true다", () => {
  const { buildPieChartAriaLabel } = requireProject("lib/analytics/chart-colors.ts");
  assert.equal(buildPieChartAriaLabel([]), "선택 기간의 소비 내역 없음");
  assert.equal(
    buildPieChartAriaLabel([
      { category: "식비", percent: 60 },
      { category: "주거", percent: 40 },
    ]),
    "카테고리별 소비 비율: 식비 60.0%, 주거 40.0%",
  );

  const view = renderAnalyticsForQuery({
    loading: false,
    refreshing: false,
    hasData: true,
    supabaseConfigured: true,
    transactions: createAllCategoryTransactions(),
    error: "",
    errorKind: null,
    retry: () => {},
  });

  const svg = view.nodes.find((node) => node.type === "svg");
  assert.ok(svg, "파이 차트 <svg>가 렌더링되어야 합니다");
  assert.equal(svg.props.role, "img", "파이 차트 <svg>에 role='img'가 있어야 합니다");
  assert.ok(typeof svg.props["aria-label"] === "string" && svg.props["aria-label"].length > 0);
  for (const category of ALL_CATEGORIES) {
    assert.ok(
      svg.props["aria-label"].includes(category),
      `svg aria-label에 모든 카테고리(${category})가 포함되어야 합니다: ${svg.props["aria-label"]}`,
    );
  }
  assert.match(svg.props["aria-label"], /\d+\.\d+%/, "svg aria-label에 비율(%)이 포함되어야 합니다");

  const pieLabels = view.nodes.filter(
    (node) => node.type === "span" && node.props?.style?.left && node.props?.style?.top,
  );
  assert.equal(pieLabels.length, 6);
  for (const label of pieLabels) {
    assert.equal(
      label.props["aria-hidden"],
      "true",
      "파이 차트 시각 라벨에는 중복 낭독 방지를 위해 aria-hidden='true'가 있어야 합니다",
    );
  }
});

test("분석 탭 총 소비·카테고리별·상세 거래 금액에 tabular-nums를 적용하고 빈 상태에 다음 행동 안내를 제공한다", () => {
  const filled = renderAnalyticsForQuery({
    loading: false,
    refreshing: false,
    hasData: true,
    supabaseConfigured: true,
    transactions: createAllCategoryTransactions(),
    error: "",
    errorKind: null,
    retry: () => {},
  });

  // 1. 헤더 총 소비 금액과 일평균
  const totalAmountNode = filled.nodes.find(
    (node) => node.type === "p" && collectText(node).includes("1,650,000 VND"),
  );
  assert.ok(totalAmountNode, "총 소비 금액 노드가 있어야 합니다");
  assert.match(totalAmountNode.props.className || "", /\btabular-nums\b/, "총 소비 금액에 tabular-nums 필요");

  const avgNode = filled.nodes.find((node) => node.props?.["data-analytics-comparison"]);
  assert.ok(avgNode, "일평균 금액 노드가 있어야 합니다");
  assert.match(avgNode.props.className || "", /\btabular-nums\b/, "일평균 금액에 tabular-nums 필요");

  // 2. 카테고리별 금액(6개)
  const categoryButtons = filled.nodes.filter(
    (node) => node.type === "button" && node.props?.["aria-pressed"] !== undefined,
  );
  assert.equal(categoryButtons.length, 6, "6개 카테고리 버튼이 렌더링되어야 합니다");
  for (const button of categoryButtons) {
    const children = Array.isArray(button.props.children) ? button.props.children : [button.props.children];
    const amountParagraph = children.find((child) => child?.type === "p");
    assert.ok(amountParagraph, "카테고리 금액 <p>가 있어야 합니다");
    assert.match(amountParagraph.props.className || "", /\btabular-nums\b/, "카테고리별 금액에 tabular-nums 필요");
  }

  // 3. 카테고리 상세 합계와 상세 거래 기록 금액
  const detailTotal = filled.nodes.find((node) => node.props?.["data-category-detail-total"]);
  assert.ok(detailTotal, "카테고리 상세 합계 노드가 있어야 합니다");
  assert.match(detailTotal.props.className || "", /\btabular-nums\b/, "카테고리 상세 합계에 tabular-nums 필요");

  const detailButton = filled.nodes.find(
    (node) => node.type === "button" && collectText(node).includes("식비 메모"),
  );
  assert.ok(detailButton, "상세 거래 기록 버튼이 있어야 합니다");
  const detailHtml = renderToStaticMarkup(detailButton);
  assert.match(detailHtml, /\btabular-nums\b/, "상세 거래 기록 금액에 tabular-nums 필요");
  assert.match(detailHtml, /text-sm font-semibold[^>]*>500,000 VND<\/span><span[^>]*text-xs[^>]*>2,800 KRW<\/span>/);

  // 4. 빈 상태 다음 행동 안내
  const empty = renderAnalyticsForQuery({
    loading: false,
    refreshing: false,
    hasData: true,
    supabaseConfigured: true,
    transactions: [],
    error: "",
    errorKind: null,
    retry: () => {},
  });
  assert.match(empty.text, /달력 탭/, "빈 상태에 달력 탭으로 이동하는 다음 행동 안내가 있어야 합니다");
  const sections = empty.nodes.filter((node) => node.type === "section");
  assert.equal(sections.length, 3);
  assert.match(collectText(sections[1]), /달력 탭/, "카테고리 목록 빈 상태에 다음 행동 안내가 있어야 합니다");
  assert.match(collectText(sections[2]), /달력 탭/, "상세 내역 빈 상태에 다음 행동 안내가 있어야 합니다");
});

test("분석 탭은 월 헤더 연·월 중복과 환경변수 문구를 제거하고 시맨틱 다크/고대비 토큰과 focus-visible 링을 사용한다", () => {
  const base = {
    loading: false,
    refreshing: false,
    hasData: true,
    supabaseConfigured: true,
    transactions: createAllCategoryTransactions(),
    error: "",
    errorKind: null,
    retry: () => {},
  };

  const filled = renderAnalyticsForQuery(base);
  const empty = renderAnalyticsForQuery({ ...base, transactions: [] });
  const errored = renderAnalyticsForQuery({ ...base, error: "failure", errorKind: "unavailable" });
  const unconfigured = renderAnalyticsForQuery({ ...base, supabaseConfigured: false });

  // 1. MonthNav 유지 + 헤더 부제 연·월 중복 제거
  const header = filled.nodes.find((node) => node.type === "header");
  assert.ok(header, "헤더가 렌더링되어야 합니다");
  assert.ok(filled.nodes.some((node) => node.type === "MonthNav"), "MonthNav는 유지되어야 합니다");
  const summary = filled.nodes.find((node) => node.props?.["data-month-summary"]);
  const headerText = collectText(summary);
  assert.ok(headerText.includes("총 소비"), "헤더에 '총 소비' 라벨이 있어야 합니다");
  assert.doesNotMatch(headerText, /2026년\s*10월/, "MonthNav 아래 헤더 부제에 연·월이 중복 표시되면 안 됩니다");

  // 2. 환경변수/내부 구현 문구 미노출
  for (const view of [filled, empty, errored, unconfigured]) {
    assert.doesNotMatch(view.text, /Supabase|환경변수/i, "내부 환경변수 문구가 노출되면 안 됩니다");
  }

  // 3. 모든 인터랙티브 버튼의 focus-visible 링 및 최소 44px 터치 타겟
  for (const view of [filled, errored]) {
    const buttons = view.nodes.filter((node) => node.type === "button");
    assert.ok(buttons.length > 0);
    for (const button of buttons) {
      const cls = button.props?.className || "";
      assert.match(cls, /focus-visible:/, `버튼에 focus-visible 링이 있어야 합니다: ${cls}`);
      assert.match(cls, /\bmin-h-11\b|\bh-11\b/, `버튼에 최소 44px 터치 타겟이 있어야 합니다: ${cls}`);
    }
  }

  // 4. 하드코딩 라이트 색상 제거 및 시맨틱 토큰 전환 검증
  const forbiddenHardcodes =
    /\b(bg-white(?:\/\d+)?|bg-slate-\d+|text-slate-\d+|border-slate-\d+|bg-red-\d+|text-red-\d+|border-red-\d+)\b/;
  const source = fs.readFileSync(path.join(rootDir, "components/analytics/analytics-view.tsx"), "utf8");
  assert.doesNotMatch(source, forbiddenHardcodes, "분석 화면에 하드코딩 라이트 색상 클래스가 남아 있으면 안 됩니다");
  assert.doesNotMatch(source, /\btext-\[(?:9|10)px\]/, "분석 화면에 9px/10px 폰트가 남아 있으면 안 됩니다");
  for (const token of [
    "--surface",
    "--surface-subtle",
    "--foreground",
    "--text-secondary",
    "--text-muted",
    "--border",
    "--danger-bg",
    "--danger-fg",
    "--focus-ring",
  ]) {
    assert.ok(source.includes(`var(${token})`), `분석 화면에 시맨틱 토큰 ${token}가 사용되어야 합니다`);
  }
});


