import type { CategorySummary } from "@/types/analytics";
import type { SpendingCategory } from "@/types/transactions";

/** 파이 차트 조각·카테고리 목록 배지의 기준 색(기존 범례 6색 유지). */
export const CATEGORY_COLORS: Record<SpendingCategory, string> = {
  식비: "#f85f5a",
  생활: "#ff9f4a",
  유흥: "#ffd34f",
  깨비: "#62c96b",
  주거: "#4fc9c1",
  기타: "#5b8def",
};

/** 6개 카테고리 배지 배경 위에서 모두 4.5:1 이상(4.57:1~10.32:1)을 충족하는 고정 어두운 잉크 색. */
export const CATEGORY_BADGE_TEXT_COLOR = "#1f2933";

/** app/globals.css의 --surface 라이트·다크 기준 색. */
export const LIGHT_SURFACE_HEX = "#ffffff";
export const DARK_SURFACE_HEX = "#161d24";

export type CategoryPieLabelColor = {
  light: string;
  dark: string;
  className: string;
};

/**
 * 불투명 표면(--surface: 라이트 #ffffff, 다크 #161d24) 위에서
 * 모두 WCAG 2.1 4.5:1 이상을 충족하는 카테고리별 파이 차트 라벨 텍스트 색.
 */
export const CATEGORY_PIE_LABEL_COLORS: Record<SpendingCategory, CategoryPieLabelColor> = {
  식비: { light: "#c81e1e", dark: "#ff8a86", className: "text-[#c81e1e] dark:text-[#ff8a86]" },
  생활: { light: "#b44b00", dark: "#ffb36b", className: "text-[#b44b00] dark:text-[#ffb36b]" },
  유흥: { light: "#8a5a00", dark: "#ffd966", className: "text-[#8a5a00] dark:text-[#ffd966]" },
  깨비: { light: "#176f2c", dark: "#7ae082", className: "text-[#176f2c] dark:text-[#7ae082]" },
  주거: { light: "#0d6e68", dark: "#6ee0d8", className: "text-[#0d6e68] dark:text-[#6ee0d8]" },
  기타: { light: "#1d4ed8", dark: "#8cb4ff", className: "text-[#1d4ed8] dark:text-[#8cb4ff]" },
};

function parseHexChannel(hex: string, offset: number): number {
  return Number.parseInt(hex.slice(offset, offset + 2), 16);
}

/** WCAG 2.1 상대 휘도(0~1)를 계산한다. */
export function getRelativeLuminance(hex: string): number {
  const normalized = hex.trim();
  if (!/^#[0-9a-f]{6}$/i.test(normalized)) {
    throw new Error(`6자리 16진수 색이 필요합니다: ${hex}`);
  }
  const [r, g, b] = [1, 3, 5].map((offset) => {
    const s = parseHexChannel(normalized, offset) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.1 명암비(1~21)를 계산한다. */
export function getContrastRatio(foregroundHex: string, backgroundHex: string): number {
  const l1 = getRelativeLuminance(foregroundHex);
  const l2 = getRelativeLuminance(backgroundHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/** 스크린 리더가 파이 차트 전체 카테고리·비율을 한 번에 읽을 수 있도록 요약 문구를 만든다. */
export function buildPieChartAriaLabel(
  summaries: ReadonlyArray<Pick<CategorySummary, "category" | "percent">>,
): string {
  if (summaries.length === 0) {
    return "선택 기간의 소비 내역 없음";
  }

  const items = summaries.map((summary) => `${summary.category} ${summary.percent.toFixed(1)}%`);
  return `카테고리별 소비 비율: ${items.join(", ")}`;
}

