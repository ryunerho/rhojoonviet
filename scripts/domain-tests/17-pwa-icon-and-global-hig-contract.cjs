/* eslint-disable @typescript-eslint/no-require-imports */

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { requireProject, rootDir, test } = require("./harness.cjs");

test("PWA 앱 아이콘은 자체 borderRadius·border 없이 풀블리드 배경과 maskable 안전 여백으로 렌더링된다", () => {
  const iconModule = requireProject("app/icon-image.tsx");
  assert.equal(typeof iconModule.renderMoneyIconElement, "function", "renderMoneyIconElement가 공개되어야 한다");

  for (const size of [180, 192, 512]) {
    const element = iconModule.renderMoneyIconElement(size);
    const rootStyle = element.props.style;

    assert.equal(rootStyle.width, "100%");
    assert.equal(rootStyle.height, "100%");
    assert.equal(rootStyle.display, "flex");
    assert.equal(rootStyle.alignItems, "center");
    assert.equal(rootStyle.justifyContent, "center");
    assert.ok(typeof rootStyle.background === "string" && rootStyle.background.length > 0, "풀블리드 배경색이 있어야 한다");
    assert.equal(rootStyle.borderRadius, undefined, `size=${size} 아이콘에 자체 borderRadius가 없어야 한다`);
    assert.equal(rootStyle.border, undefined, `size=${size} 아이콘에 외곽 border가 없어야 한다`);

    const child = element.props.children;
    const fontSize = child.props.style.fontSize;
    const ratio = fontSize / size;
    assert.ok(
      ratio >= 0.44 && ratio <= 0.56,
      `size=${size} 아이콘 중앙 심볼 비율(${ratio.toFixed(2)})이 iOS/Android maskable 안전 여백(0.44~0.56)을 지켜야 한다`,
    );
  }

  for (const routeFile of [
    "app/apple-touch-icon.png/route.tsx",
    "app/apple-touch-icon-180x180.png/route.tsx",
    "app/apple-touch-icon-precomposed.png/route.tsx",
    "app/icon-192.png/route.tsx",
    "app/icon-512.png/route.tsx",
  ]) {
    const source = fs.readFileSync(path.join(rootDir, routeFile), "utf8");
    assert.match(source, /createMoneyIconResponse\(/, `${routeFile}는 createMoneyIconResponse를 사용해야 한다`);
  }

  const manifestSource = fs.readFileSync(path.join(rootDir, "app/manifest.ts"), "utf8");
  assert.doesNotMatch(manifestSource, /#159a73/i, "manifest theme_color도 접근성 강조색을 사용해야 한다");
});

function collectUiFiles(dirPath, results = []) {
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    const relPath = path.relative(rootDir, fullPath).replace(/\\/g, "/");

    if (entry.isDirectory()) {
      if (relPath === "app/api") continue;
      collectUiFiles(fullPath, results);
      continue;
    }

    if (!/\.(ts|tsx)$/.test(entry.name)) continue;
    if (relPath.endsWith("/route.ts") || relPath.endsWith("/route.tsx")) continue;
    if (relPath === "app/manifest.ts" || relPath === "app/icon-image.tsx") continue;
    results.push({ relPath, fullPath });
  }

  return results;
}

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

function contrastRatio(fgRaw, bgRaw) {
  const bg = parseColor(bgRaw);
  const fgParsed = parseColor(fgRaw);
  const fg = fgParsed.a < 1
    ? {
        r: Math.round(fgParsed.r * fgParsed.a + bg.r * (1 - fgParsed.a)),
        g: Math.round(fgParsed.g * fgParsed.a + bg.g * (1 - fgParsed.a)),
        b: Math.round(fgParsed.b * fgParsed.a + bg.b * (1 - fgParsed.a)),
        a: 1,
      }
    : fgParsed;

  const luminance = (rgb) => {
    const [r, g, b] = [rgb.r, rgb.g, rgb.b].map((c) => {
      const s = c / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  const l1 = luminance(fg);
  const l2 = luminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function parseRootTokens(block) {
  const tokens = {};
  for (const match of block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    tokens[match[1]] = match[2].trim();
  }
  return tokens;
}

function extractMediaBlock(css, mediaHeader) {
  const start = css.indexOf(mediaHeader);
  assert.ok(start >= 0, `${mediaHeader} 블록이 app/globals.css에 있어야 한다`);
  const braceStart = css.indexOf("{", start);
  let depth = 0;
  for (let i = braceStart; i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    else if (css[i] === "}") {
      depth -= 1;
      if (depth === 0) return css.slice(braceStart + 1, i);
    }
  }
  throw new Error(`${mediaHeader} 닫는 중괄호를 찾지 못했습니다.`);
}

test("전역 HIG 계약: UI 전체에서 9~10px·window.confirm·금지 용어·하드코딩 라이트 전용 색상이 남아 있지 않다", () => {
  const uiFiles = [
    ...collectUiFiles(path.join(rootDir, "components")),
    ...collectUiFiles(path.join(rootDir, "app")),
  ];
  assert.ok(uiFiles.length >= 30, "전역 검사 대상 UI 파일이 충분해야 한다");

  const forbiddenPatterns = [
    { name: "9px 폰트", regex: /text-\[9px\]/ },
    {
      name: "10px 폰트",
      regex: /text-\[10px\]/,
      // 7열 모바일 달력 셀의 VND 금액(예: 12,500k)은 PWA 잘림 방지를 위해 10px 1곳만 예외 허용(Task 121).
      allowFiles: new Set(["components/calendar/calendar-month-grid.tsx"]),
    },
    { name: "window.confirm", regex: /\bwindow\.confirm\b/ },
    { name: "Electricity Price", regex: /Electricity Price/ },
    { name: "Customize", regex: /\bCustomize\b/ },
    { name: "APP_SESSION_SECRET", regex: /APP_SESSION_SECRET/ },
    { name: "Supabase 환경변수", regex: /Supabase 환경변수/ },
    { name: "거래 데이터 관리", regex: /거래 데이터 관리/ },
    { name: "DB 반영", regex: /DB 반영/ },
    { name: "하드코딩 bg-white", regex: /\bbg-white(?![/\-])/ },
    { name: "하드코딩 bg-slate-*", regex: /\bbg-slate-\d+/ },
    { name: "하드코딩 text-slate-*", regex: /\btext-slate-\d+/ },
    { name: "하드코딩 border-slate-*", regex: /\bborder-slate-\d+/ },
  ];

  const violations = [];
  for (const { relPath, fullPath } of uiFiles) {
    const content = fs.readFileSync(fullPath, "utf8");
    for (const rule of forbiddenPatterns) {
      if (rule.allowFiles?.has(relPath)) continue;
      if (rule.regex.test(content)) {
        violations.push(`${relPath}: ${rule.name}`);
      }
    }
  }

  assert.deepEqual(violations, [], `전역 HIG 계약 위반 발견:\n${violations.join("\n")}`);
});

test("전역 HIG 명암비 계약: 라이트·다크·고대비 4개 모드 핵심 토큰과 분석 차트 색상이 모두 WCAG 2.1 4.5:1 이상이다", () => {
  const css = fs.readFileSync(path.join(rootDir, "app/globals.css"), "utf8");
  const rootEnd = css.indexOf("}", css.indexOf(":root {"));
  const lightTokens = parseRootTokens(css.slice(css.indexOf(":root {"), rootEnd + 1));
  const darkTokens = {
    ...lightTokens,
    ...parseRootTokens(extractMediaBlock(css, "@media (prefers-color-scheme: dark) {")),
  };
  const hcLightTokens = {
    ...lightTokens,
    ...parseRootTokens(extractMediaBlock(css, "@media (prefers-contrast: more) {")),
  };
  const hcDarkTokens = {
    ...darkTokens,
    ...parseRootTokens(extractMediaBlock(css, "@media (prefers-color-scheme: dark) and (prefers-contrast: more) {")),
  };

  const pairs = [
    ["--foreground", "--surface"],
    ["--foreground", "--surface-elevated"],
    ["--foreground", "--app-background"],
    ["--text-secondary", "--surface"],
    ["--text-secondary", "--surface-elevated"],
    ["--text-muted", "--surface"],
    ["--text-muted", "--surface-elevated"],
    ["--accent-fg", "--accent"],
    ["--accent-fg", "--accent-hover"],
    ["--accent-strong", "--accent-soft"],
    ["--accent-strong", "--surface"],
    ["--danger-fg", "--danger-bg"],
    ["--warning-fg", "--warning-bg"],
    ["--success-fg", "--success-bg"],
    ["--neutral-fg", "--neutral-bg"],
    ["--control-dark-fg", "--control-dark-bg"],
    ["--header-secondary", "--accent"],
  ];

  for (const [modeName, tokens] of [
    ["light", lightTokens],
    ["dark", darkTokens],
    ["high-contrast-light", hcLightTokens],
    ["high-contrast-dark", hcDarkTokens],
  ]) {
    for (const [fgKey, bgKey] of pairs) {
      const ratio = contrastRatio(tokens[fgKey], tokens[bgKey]);
      assert.ok(
        ratio >= 4.5,
        `${modeName} ${fgKey}(${tokens[fgKey]}) on ${bgKey}(${tokens[bgKey]}) 명암비 ${ratio.toFixed(2)} < 4.5`,
      );
    }
  }

  const { CATEGORY_BADGE_TEXT_COLOR, CATEGORY_COLORS, CATEGORY_PIE_LABEL_COLORS } = requireProject(
    "lib/analytics/chart-colors.ts",
  );
  for (const [category, bgHex] of Object.entries(CATEGORY_COLORS)) {
    const badgeRatio = contrastRatio(CATEGORY_BADGE_TEXT_COLOR, bgHex);
    assert.ok(badgeRatio >= 4.5, `분석 배지 ${category} 명암비 ${badgeRatio.toFixed(2)} < 4.5`);

    const labelSpec = CATEGORY_PIE_LABEL_COLORS[category];
    const lightLabelRatio = contrastRatio(labelSpec.light, lightTokens["--surface"]);
    const darkLabelRatio = contrastRatio(labelSpec.dark, darkTokens["--surface"]);
    assert.ok(lightLabelRatio >= 4.5, `분석 라이트 차트 라벨 ${category} 명암비 ${lightLabelRatio.toFixed(2)} < 4.5`);
    assert.ok(darkLabelRatio >= 4.5, `분석 다크 차트 라벨 ${category} 명암비 ${darkLabelRatio.toFixed(2)} < 4.5`);
  }
});
