/* eslint-disable @typescript-eslint/no-require-imports */

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const { requireProject, rootDir, test } = require("./harness.cjs");

function parseColor(raw) {
  const value = raw.trim();
  if (/^#[0-9a-f]{6}$/i.test(value)) {
    return {
      r: Number.parseInt(value.slice(1, 3), 16),
      g: Number.parseInt(value.slice(3, 5), 16),
      b: Number.parseInt(value.slice(5, 7), 16),
      a: 1,
    };
  }
  if (/^#[0-9a-f]{3}$/i.test(value)) {
    return {
      r: Number.parseInt(value[1] + value[1], 16),
      g: Number.parseInt(value[2] + value[2], 16),
      b: Number.parseInt(value[3] + value[3], 16),
      a: 1,
    };
  }
  const rgbaMatch = value.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([0-9.]+))?\s*\)$/i);
  if (rgbaMatch) {
    return {
      r: Number(rgbaMatch[1]),
      g: Number(rgbaMatch[2]),
      b: Number(rgbaMatch[3]),
      a: rgbaMatch[4] === undefined ? 1 : Number(rgbaMatch[4]),
    };
  }
  throw new Error(`지원하지 않는 색 형식: ${raw}`);
}

function compositeOver(fg, bg) {
  const a = fg.a;
  return {
    r: Math.round(fg.r * a + bg.r * (1 - a)),
    g: Math.round(fg.g * a + bg.g * (1 - a)),
    b: Math.round(fg.b * a + bg.b * (1 - a)),
    a: 1,
  };
}

function relativeLuminance(rgb) {
  const linear = [rgb.r, rgb.g, rgb.b].map((channel) => {
    const s = channel / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(fgRaw, bgRaw) {
  const bg = parseColor(bgRaw);
  const fgParsed = parseColor(fgRaw);
  const fg = fgParsed.a < 1 ? compositeOver(fgParsed, bg) : fgParsed;
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function extractBalancedBlock(css, startIndex) {
  let depth = 0;
  let openIndex = -1;
  for (let i = startIndex; i < css.length; i += 1) {
    if (css[i] === "{") {
      if (depth === 0) openIndex = i;
      depth += 1;
    } else if (css[i] === "}") {
      depth -= 1;
      if (depth === 0 && openIndex !== -1) {
        return css.slice(openIndex + 1, i);
      }
    }
  }
  return null;
}

function extractCssVars(block) {
  const vars = {};
  if (!block) return vars;
  const regex = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  let match;
  while ((match = regex.exec(block)) !== null) {
    vars[match[1]] = match[2].trim();
  }
  return vars;
}

function findMediaBlock(css, queryPattern) {
  const regex = new RegExp(`@media\\s*${queryPattern}`, "i");
  const match = regex.exec(css);
  if (!match) return null;
  return extractBalancedBlock(css, match.index);
}

function extractRootVarsInBlock(block) {
  if (!block) return {};
  const match = /:root\s*\{/.exec(block);
  if (!match) return {};
  return extractCssVars(extractBalancedBlock(block, match.index));
}

function resolveVar(tokens, name, depth = 0) {
  if (depth > 5) throw new Error(`순환 CSS 변수 참조: ${name}`);
  const value = tokens[name];
  assert.ok(value, `필수 CSS 토큰 누락: ${name}`);
  const refMatch = value.match(/^var\((--[a-z0-9-]+)\)$/i);
  if (refMatch) {
    return resolveVar(tokens, refMatch[1], depth + 1);
  }
  return value;
}

test("디자인 토큰은 라이트·다크·고대비 모드에서 WCAG 2.1 명암비 4.5:1 이상과 외관/포커스 규칙을 충족한다", () => {
  // 독립 WCAG 2.1 기준값 검증 (명암비 계산기 자체의 정확성 확인)
  assert.equal(Number(contrastRatio("#ffffff", "#000000").toFixed(2)), 21.0);
  assert.ok(contrastRatio("#ffffff", "#159a73") < 4.5);
  assert.ok(contrastRatio("#ffffff", "#0f7e5f") >= 5.0);

  const css = fs.readFileSync(path.join(rootDir, "app/globals.css"), "utf8");
  const lightTokens = extractRootVarsInBlock(css);

  const darkBlock = findMediaBlock(css, "\\(\\s*prefers-color-scheme\\s*:\\s*dark\\s*\\)");
  assert.ok(darkBlock, "@media (prefers-color-scheme: dark) 블록이 있어야 합니다");
  const darkTokens = { ...lightTokens, ...extractRootVarsInBlock(darkBlock) };

  const highContrastBlock = findMediaBlock(css, "\\(\\s*prefers-contrast\\s*:\\s*more\\s*\\)");
  assert.ok(highContrastBlock, "@media (prefers-contrast: more) 블록이 있어야 합니다");
  const highContrastLightTokens = { ...lightTokens, ...extractRootVarsInBlock(highContrastBlock) };

  const highContrastDarkBlock = findMediaBlock(
    css,
    "\\(\\s*prefers-color-scheme\\s*:\\s*dark\\s*\\)\\s*and\\s*\\(\\s*prefers-contrast\\s*:\\s*more\\s*\\)",
  );
  assert.ok(highContrastDarkBlock, "다크 + 고대비 미디어 쿼리 블록이 있어야 합니다");
  const highContrastDarkTokens = { ...darkTokens, ...extractRootVarsInBlock(highContrastDarkBlock) };

  const reducedTransparencyBlock = findMediaBlock(css, "\\(\\s*prefers-reduced-transparency\\s*:\\s*reduce\\s*\\)");
  assert.ok(reducedTransparencyBlock, "@media (prefers-reduced-transparency: reduce) 블록이 있어야 합니다");
  assert.match(reducedTransparencyBlock, /backdrop-filter\s*:\s*none/i);

  // 전역 :focus-visible 링 규칙
  assert.match(css, /:focus-visible\s*\{[\s\S]*outline\s*:/);

  // 다크 모드에서는 기본 배경과 상승 표면(시트·모달·탭바)을 구분한다.
  assert.notEqual(
    resolveVar(darkTokens, "--app-background").toLowerCase(),
    resolveVar(darkTokens, "--surface-elevated").toLowerCase(),
  );

  // 필수 토큰과 전경/배경 명암비 4.5:1 이상 검증
  const contrastPairs = [
    ["--accent-fg", "--accent"],
    ["--accent-fg", "--accent-hover"],
    ["--header-secondary", "--accent"],
    ["--accent-strong", "--surface"],
    ["--accent-strong", "--surface-elevated"],
    ["--accent-strong", "--accent-soft"],
    ["--foreground", "--app-background"],
    ["--foreground", "--surface"],
    ["--foreground", "--surface-elevated"],
    ["--foreground", "--surface-subtle"],
    ["--text-secondary", "--app-background"],
    ["--text-secondary", "--surface"],
    ["--text-secondary", "--surface-elevated"],
    ["--text-secondary", "--surface-subtle"],
    ["--text-muted", "--app-background"],
    ["--text-muted", "--surface"],
    ["--text-muted", "--surface-elevated"],
    ["--text-muted", "--surface-subtle"],
    ["--muted", "--surface"],
    ["--danger-fg", "--danger-bg"],
    ["--warning-fg", "--warning-bg"],
    ["--success-fg", "--success-bg"],
    ["--neutral-fg", "--neutral-bg"],
    ["--control-dark-fg", "--control-dark-bg"],
  ];

  const modes = [
    ["light", lightTokens],
    ["dark", darkTokens],
    ["high-contrast-light", highContrastLightTokens],
    ["high-contrast-dark", highContrastDarkTokens],
  ];

  for (const [modeName, tokens] of modes) {
    assert.ok(resolveVar(tokens, "--border"), `${modeName}: --border 누락`);
    assert.ok(resolveVar(tokens, "--border-strong"), `${modeName}: --border-strong 누락`);
    assert.ok(resolveVar(tokens, "--focus-ring"), `${modeName}: --focus-ring 누락`);
    assert.ok(resolveVar(tokens, "--tabbar-bg"), `${modeName}: --tabbar-bg 누락`);

    for (const [fgToken, bgToken] of contrastPairs) {
      const fg = resolveVar(tokens, fgToken);
      const bg = resolveVar(tokens, bgToken);
      const ratio = contrastRatio(fg, bg);
      assert.ok(
        ratio >= 4.5,
        `[${modeName}] ${fgToken}(${fg}) on ${bgToken}(${bg}) 명암비 ${ratio.toFixed(2)}:1 < 4.5:1`,
      );
    }
  }

  // 레이아웃 themeColor는 기존 저대비 #159a73 대신 접근성 강조색을 사용한다.
  const layoutSource = fs.readFileSync(path.join(rootDir, "app/layout.tsx"), "utf8");
  assert.doesNotMatch(layoutSource, /#159a73/i);
});

test("공통 컨트롤(CurrencyToggle·StatusMessage·MonthNav·BottomTabNav)은 ARIA·크기·활성 아이콘 계약을 충족한다", () => {
  const { CurrencyToggle } = requireProject("components/ui/currency-toggle.tsx");
  const { StatusMessage } = requireProject("components/ui/status-message.tsx");
  const { MonthNav } = requireProject("components/ui/month-nav.tsx");
  const { BottomTabNav } = requireProject("components/tabs/bottom-tab-nav.tsx");
  const { APP_TABS } = requireProject("components/tabs/tab-config.ts");

  // 1. CurrencyToggle: aria-pressed 및 고대비 시맨틱 기본 스타일
  const toggleHtml = renderToStaticMarkup(
    React.createElement(CurrencyToggle, { currency: "VND", onChange: () => {} }),
  );
  assert.match(toggleHtml, /<button[^>]*aria-pressed="true"[^>]*>VND<\/button>/);
  assert.match(toggleHtml, /<button[^>]*aria-pressed="false"[^>]*>KRW<\/button>/);
  assert.doesNotMatch(toggleHtml, /\btext-white\/(75|80)\b/);
  assert.doesNotMatch(toggleHtml, /(?:^|[\s"])bg-white(?=[\s"])/);
  assert.match(toggleHtml, /bg-\[var\(--surface\)\]/);

  const toggleKrwHtml = renderToStaticMarkup(
    React.createElement(CurrencyToggle, { currency: "KRW", onChange: () => {} }),
  );
  assert.match(toggleKrwHtml, /<button[^>]*aria-pressed="false"[^>]*>VND<\/button>/);
  assert.match(toggleKrwHtml, /<button[^>]*aria-pressed="true"[^>]*>KRW<\/button>/);

  // 2. StatusMessage: error 기본 role="alert", 그 외 role="status", 명시 role 우선, 시맨틱 토큰 사용
  const errorMsgHtml = renderToStaticMarkup(
    React.createElement(StatusMessage, { tone: "error" }, "저장 실패"),
  );
  assert.match(errorMsgHtml, /role="alert"/);
  assert.match(errorMsgHtml, /var\(--danger-bg\)/);
  assert.match(errorMsgHtml, /var\(--danger-fg\)/);
  assert.doesNotMatch(errorMsgHtml, /\bbg-red-50\b/);

  for (const [tone, expectedBg] of [
    ["success", "--success-bg"],
    ["info", "--warning-bg"],
    ["neutral", "--neutral-bg"],
    ["idle", "--neutral-bg"],
  ]) {
    const html = renderToStaticMarkup(React.createElement(StatusMessage, { tone }, "안내"));
    assert.match(html, /role="status"/, `${tone} 기본 role은 status`);
    assert.ok(html.includes(`var(${expectedBg})`), `${tone}는 ${expectedBg} 시맨틱 토큰을 사용해야 함`);
  }

  const overriddenRoleHtml = renderToStaticMarkup(
    React.createElement(StatusMessage, { tone: "error", role: "status" }, "안내성 오류"),
  );
  assert.match(overriddenRoleHtml, /role="status"/);

  // 3. MonthNav: 640px 초과에서도 14px 이상(text-sm/text-base) 유지 및 포커스 표시 유지
  const monthNavHtml = renderToStaticMarkup(
    React.createElement(MonthNav, { month: "2026-12", setMonth: () => {}, label: "달력 조회 월" }),
  );
  const inputMatch = monthNavHtml.match(/<input[^>]*type="month"[^>]*>/);
  assert.ok(inputMatch, "month 입력 요소가 렌더링되어야 합니다");
  assert.match(monthNavHtml, /<label[^>]*place-items-center[^>]*>.*<span aria-hidden="true"[^>]*text-center[^>]*>2026년 12월<\/span>/);
  assert.match(inputMatch[0], /value="2026-12"/);
  assert.doesNotMatch(inputMatch[0], /\btext-\[11px\]|\btext-xs\b/);
  assert.match(inputMatch[0], /\btext-(sm|base)\b/);
  if (/\boutline-none\b/.test(inputMatch[0])) {
    assert.match(inputMatch[0], /focus-visible:/);
  }

  // 4. BottomTabNav: D-027 5개 탭 이름·개수·순서 유지 + 활성 아이콘 채움 구분 + 투명도 줄이기 클래스
  assert.deepEqual(
    APP_TABS.map((tab) => [tab.id, tab.label]),
    [
      ["calendar", "달력"],
      ["analytics", "분석"],
      ["calculator", "계산"],
      ["electric", "전기"],
      ["database", "설정"],
    ],
  );

  const navHtml = renderToStaticMarkup(
    React.createElement(BottomTabNav, {
      activeTab: "analytics",
      tabs: APP_TABS,
      onTabChange: () => {},
    }),
  );
  assert.match(navHtml, /class="[^"]*app-tabbar-surface[^"]*"/);
  assert.doesNotMatch(navHtml, /\bbg-white\/95\b/);
  assert.doesNotMatch(navHtml, /focus-visible:ring-offset-white/);

  const tabButtons = navHtml.match(/<button[\s\S]*?<\/button>/g) ?? [];
  assert.equal(tabButtons.length, 5);

  const activeButton = tabButtons.find((btn) => btn.includes('aria-current="page"'));
  assert.ok(activeButton && activeButton.includes("분석"), "활성 탭(분석)에 aria-current=page가 있어야 합니다");
  assert.match(activeButton, /<svg[^>]*fill="currentColor"/, "활성 탭 아이콘은 채움 스타일이어야 합니다");

  const inactiveButtons = tabButtons.filter((btn) => !btn.includes('aria-current="page"'));
  assert.equal(inactiveButtons.length, 4);
  for (const btn of inactiveButtons) {
    assert.match(btn, /<svg[^>]*fill="none"/, "비활성 탭 아이콘은 아웃라인이어야 합니다");
  }
});

test("주요 버튼·모달·로그인·오류 화면·헤더 보조 문구는 시맨틱 토큰을 사용하고 수동 테마 스위치가 없다", () => {
  const { ActionButton } = requireProject("components/ui/action-button.tsx");
  const { ModalCard } = requireProject("components/ui/modal-card.tsx");
  const { ConfirmDialog } = requireProject("components/ui/confirm-dialog.tsx");
  const { NoticeDialog } = requireProject("components/ui/notice-dialog.tsx");
  const { LoginForm } = requireProject("app/login/login-form.tsx");
  const {
    ErrorScreen,
    errorScreenPrimaryButtonClass,
    errorScreenSecondaryButtonClass,
  } = requireProject("components/layout/error-screen.tsx");

  const forbiddenLightHardcodes =
    /(?:^|[\s"])(bg-white|bg-slate-50|bg-slate-100|bg-slate-950|bg-red-50|bg-amber-50|text-slate-950|text-slate-900|text-slate-700|text-slate-600|text-slate-500|text-red-600)(?=[\s"])/;

  // 1. ActionButton 5종 variant
  const primaryBtn = renderToStaticMarkup(React.createElement(ActionButton, { variant: "primary" }, "저장"));
  assert.match(primaryBtn, /bg-\[var\(--accent\)\]/);
  assert.match(primaryBtn, /text-\[var\(--accent-fg\)\]/);
  assert.match(primaryBtn, /hover:bg-\[var\(--accent-hover\)\]/);
  assert.doesNotMatch(primaryBtn, forbiddenLightHardcodes);

  for (const [variant, expectedTokens] of [
    ["outline", ["--surface", "--accent-strong"]],
    ["dark", ["--control-dark-bg", "--control-dark-fg"]],
    ["muted", ["--surface-subtle", "--foreground"]],
    ["danger", ["--danger-bg", "--danger-fg"]],
  ]) {
    const html = renderToStaticMarkup(React.createElement(ActionButton, { variant }, variant));
    assert.doesNotMatch(html, forbiddenLightHardcodes, `ActionButton(${variant})에 하드코딩 라이트 색이 잔존`);
    for (const token of expectedTokens) {
      assert.ok(html.includes(`var(${token})`), `ActionButton(${variant})는 ${token}를 사용해야 합니다`);
    }
  }

  // 2. ModalCard · ConfirmDialog · NoticeDialog
  const modalHtml = renderToStaticMarkup(
    React.createElement(
      ModalCard,
      { dialogRef: null, role: "dialog", labelledBy: "modal-title" },
      React.createElement("h2", { id: "modal-title" }, "제목"),
    ),
  );
  assert.match(modalHtml, /bg-\[var\(--overlay\)\]/);
  assert.match(modalHtml, /bg-\[var\(--surface-elevated\)\]/);
  assert.doesNotMatch(modalHtml, forbiddenLightHardcodes);

  const confirmHtml = renderToStaticMarkup(
    React.createElement(ConfirmDialog, {
      title: "삭제할까요?",
      description: "선택한 거래 기록을 삭제합니다.",
      details: [["카테고리", "식비"], ["금액", "50,000 VND"]],
      confirmLabel: "삭제",
      onCancel: () => {},
      onConfirm: () => {},
    }),
  );
  assert.match(confirmHtml, /role="alertdialog"/);
  assert.match(confirmHtml, /var\(--danger-bg\)/);
  assert.match(confirmHtml, /var\(--surface-subtle\)/);
  assert.doesNotMatch(confirmHtml, forbiddenLightHardcodes);

  const noticeHtml = renderToStaticMarkup(
    React.createElement(NoticeDialog, {
      title: "확인 필요",
      description: "환율을 다시 확인해 주세요.",
      onClose: () => {},
    }),
  );
  assert.match(noticeHtml, /role="alertdialog"/);
  assert.match(noticeHtml, /var\(--warning-bg\)/);
  assert.match(noticeHtml, /hover:bg-\[var\(--accent-hover\)\]/);
  assert.doesNotMatch(noticeHtml, forbiddenLightHardcodes);

  // 3. LoginForm · ErrorScreen
  const loginHtml = renderToStaticMarkup(
    React.createElement(LoginForm, { configError: true, nextPath: "/" }),
  );
  assert.match(loginHtml, /role="alert"/, "로그인 설정 오류는 role=alert로 전달되어야 합니다");
  assert.match(loginHtml, /bg-\[var\(--surface\)\]/);
  assert.doesNotMatch(loginHtml, forbiddenLightHardcodes);

  const errorScreenHtml = renderToStaticMarkup(
    React.createElement(ErrorScreen, {
      title: "오류 발생",
      description: "다시 시도해 주세요.",
      actions: React.createElement(
        React.Fragment,
        null,
        React.createElement("button", { type: "button", className: errorScreenPrimaryButtonClass }, "다시 시도"),
        React.createElement("button", { type: "button", className: errorScreenSecondaryButtonClass }, "처음으로"),
      ),
    }),
  );
  assert.match(errorScreenHtml, /bg-\[var\(--surface\)\]/);
  assert.match(errorScreenHtml, /text-\[var\(--text-secondary\)\]/);
  assert.match(errorScreenHtml, /bg-\[var\(--surface-subtle\)\]/);
  assert.doesNotMatch(errorScreenHtml, forbiddenLightHardcodes);

  // 4. 달력·분석 상단 헤더 보조 문구 대비 및 AppShell 프레임 테두리
  for (const file of ["components/calendar/calendar-view.tsx", "components/analytics/analytics-view.tsx"]) {
    const source = fs.readFileSync(path.join(rootDir, file), "utf8");
    assert.doesNotMatch(source, /\btext-white\/(75|80)\b/, `${file} 상단 헤더에 저대비 text-white/75·80이 없어야 합니다`);
    assert.match(source, /<MonthlySpendingSummary\b/);
  }
  const summarySource = fs.readFileSync(path.join(rootDir, "components/transactions/monthly-spending-summary.tsx"), "utf8");
  assert.doesNotMatch(summarySource, /\btext-white\/(75|80)\b/);
  assert.match(summarySource, /text-\[var\(--header-secondary\)\]/, "상단 헤더 보조 문구는 --header-secondary를 사용해야 합니다");

  const appShellSource = fs.readFileSync(path.join(rootDir, "components/layout/app-shell.tsx"), "utf8");
  assert.doesNotMatch(appShellSource, /sm:border-white\/80/);

  // 5. 앱 내 수동 테마 스위치는 존재하지 않는다 (OS 외관 자동 추종)
  const uiSources = [
    "app/layout.tsx",
    "components/layout/app-shell.tsx",
    "components/tabs/bottom-tab-nav.tsx",
    "components/database/database-view.tsx",
  ]
    .map((file) => fs.readFileSync(path.join(rootDir, file), "utf8"))
    .join("\n");
  assert.doesNotMatch(uiSources, /다크\s*모드|테마\s*전환|themeToggle|setTheme/i);
});
