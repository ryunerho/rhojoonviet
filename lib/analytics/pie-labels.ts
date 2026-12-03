import type { CategorySummary } from "@/types/analytics";

export const PIE_CHART_WIDTH = 320;
export const PIE_CHART_HEIGHT = 240;
export const PIE_CENTER_X = PIE_CHART_WIDTH / 2;
export const PIE_CENTER_Y = PIE_CHART_HEIGHT / 2;
export const PIE_DONUT_RADIUS = 48;
export const PIE_DONUT_STROKE_WIDTH = 32;
export const PIE_DONUT_CIRCUMFERENCE = 2 * Math.PI * PIE_DONUT_RADIUS;

const LABEL_HEIGHT = 22;
const LABEL_VERTICAL_GAP = 6;
const LABEL_STEP_Y = LABEL_HEIGHT + LABEL_VERTICAL_GAP;
const LABEL_MIN_Y = 18;
const LABEL_MAX_Y = PIE_CHART_HEIGHT - 18;
const OUTER_RIM_RADIUS = PIE_DONUT_RADIUS + PIE_DONUT_STROKE_WIDTH / 2 - 2;
const TARGET_LABEL_RADIUS = OUTER_RIM_RADIUS + 20;
const SIDE_COLUMN_INSET = 46;

export type PieLabelInput = Pick<CategorySummary, "category" | "percent" | "color">;

export type PieLabelPosition<T extends PieLabelInput = PieLabelInput> = T & {
  side: "left" | "right";
  x: number;
  y: number;
  width: number;
  height: number;
  leftPercent: number;
  topPercent: number;
  anchorX: number;
  anchorY: number;
  bendX: number;
  connectorX: number;
};

function estimateLabelWidth(summary: PieLabelInput): number {
  const percentText = `${summary.percent.toFixed(1)}%`;
  const estimated = summary.category.length * 12 + percentText.length * 7 + 16;
  return Math.min(92, Math.max(66, estimated));
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

type DraftLabel<T extends PieLabelInput> = {
  index: number;
  summary: T;
  side: "left" | "right";
  x: number;
  y: number;
  width: number;
  height: number;
  anchorX: number;
  anchorY: number;
};

function resolveSideCollisions<T extends PieLabelInput>(items: DraftLabel<T>[]) {
  if (items.length <= 1) {
    return items;
  }

  const sorted = [...items].sort((a, b) => (a.y - b.y) || (a.index - b.index));

  for (let i = 1; i < sorted.length; i += 1) {
    const minAllowed = sorted[i - 1].y + LABEL_STEP_Y;
    if (sorted[i].y < minAllowed) {
      sorted[i].y = minAllowed;
    }
  }

  const last = sorted[sorted.length - 1];
  if (last.y > LABEL_MAX_Y) {
    last.y = LABEL_MAX_Y;
    for (let i = sorted.length - 2; i >= 0; i -= 1) {
      const maxAllowed = sorted[i + 1].y - LABEL_STEP_Y;
      if (sorted[i].y > maxAllowed) {
        sorted[i].y = maxAllowed;
      }
    }
  }

  if (sorted[0].y < LABEL_MIN_Y) {
    sorted[0].y = LABEL_MIN_Y;
    for (let i = 1; i < sorted.length; i += 1) {
      const minAllowed = sorted[i - 1].y + LABEL_STEP_Y;
      if (sorted[i].y < minAllowed) {
        sorted[i].y = minAllowed;
      }
    }
  }

  return sorted;
}

/**
 * 파이 차트 조각의 중심 각도를 바탕으로 좌·우 컬럼에 라벨을 배치하고
 * 세로 충돌을 해소해 어떤 분포에서도 라벨끼리 겹치지 않도록 계산한다.
 */
export function computePieLabelPositions<T extends PieLabelInput>(
  summaries: ReadonlyArray<T>,
): Array<PieLabelPosition<T>> {
  if (summaries.length === 0) {
    return [];
  }

  let usedPercent = 0;
  const leftSide: DraftLabel<T>[] = [];
  const rightSide: DraftLabel<T>[] = [];

  summaries.forEach((summary, index) => {
    const midPercent = usedPercent + summary.percent / 2;
    usedPercent += summary.percent;

    const angle = (midPercent / 100) * Math.PI * 2 - Math.PI / 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const side: "left" | "right" = cos < 0 ? "left" : "right";
    const width = estimateLabelWidth(summary);
    const halfW = width / 2;

    const x = side === "left"
      ? clamp(SIDE_COLUMN_INSET, halfW + 2, PIE_CENTER_X - halfW - 4)
      : clamp(PIE_CHART_WIDTH - SIDE_COLUMN_INSET, PIE_CENTER_X + halfW + 4, PIE_CHART_WIDTH - halfW - 2);
    const y = clamp(PIE_CENTER_Y + sin * TARGET_LABEL_RADIUS, LABEL_MIN_Y, LABEL_MAX_Y);
    const anchorX = PIE_CENTER_X + cos * OUTER_RIM_RADIUS;
    const anchorY = PIE_CENTER_Y + sin * OUTER_RIM_RADIUS;

    const draft: DraftLabel<T> = {
      index,
      summary,
      side,
      x,
      y,
      width,
      height: LABEL_HEIGHT,
      anchorX,
      anchorY,
    };

    if (side === "left") {
      leftSide.push(draft);
    } else {
      rightSide.push(draft);
    }
  });

  const resolved = [...resolveSideCollisions(leftSide), ...resolveSideCollisions(rightSide)]
    .sort((a, b) => a.index - b.index);

  return resolved.map((item) => {
    const connectorX = item.side === "left"
      ? item.x + item.width / 2
      : item.x - item.width / 2;
    const bendX = item.side === "left"
      ? Math.min(item.anchorX, connectorX + 10)
      : Math.max(item.anchorX, connectorX - 10);

    return {
      ...item.summary,
      side: item.side,
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.height,
      leftPercent: (item.x / PIE_CHART_WIDTH) * 100,
      topPercent: (item.y / PIE_CHART_HEIGHT) * 100,
      anchorX: item.anchorX,
      anchorY: item.anchorY,
      bendX,
      connectorX,
    };
  });
}
