import type { CategorySummary } from "@/types/analytics";

export const PIE_CHART_WIDTH = 340;
export const PIE_CHART_HEIGHT = 280;
export const PIE_CENTER_X = PIE_CHART_WIDTH / 2;
export const PIE_CENTER_Y = PIE_CHART_HEIGHT / 2;
export const PIE_DONUT_RADIUS = 80;
export const PIE_DONUT_STROKE_WIDTH = 48;
export const PIE_DONUT_CIRCUMFERENCE = 2 * Math.PI * PIE_DONUT_RADIUS;

const LABEL_HEIGHT = 22;
const LABEL_VERTICAL_GAP = 5;
const LABEL_STEP_Y = LABEL_HEIGHT + LABEL_VERTICAL_GAP;
const LABEL_MIN_Y = 18;
const LABEL_MAX_Y = PIE_CHART_HEIGHT - 18;
const OUTER_RIM_RADIUS = PIE_DONUT_RADIUS + PIE_DONUT_STROKE_WIDTH / 2;
const ANCHOR_RADIUS = OUTER_RIM_RADIUS - 6;
const TARGET_LABEL_RADIUS = OUTER_RIM_RADIUS;
const HORIZONTAL_EDGE_MARGIN = 4;
const CENTER_DIVIDER_GAP = 3;
const LEADER_LINE_THRESHOLD = 4;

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
  connectorY: number;
  needsLeaderLine: boolean;
};

function estimateLabelWidth(summary: PieLabelInput): number {
  const percentText = `${summary.percent.toFixed(1)}%`;
  const estimated = summary.category.length * 11.5 + percentText.length * 6.5 + 18;
  return Math.min(90, Math.max(68, estimated));
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

type DraftLabel<T extends PieLabelInput> = {
  index: number;
  summary: T;
  side: "left" | "right";
  idealY: number;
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

  const sorted = [...items].sort((a, b) => (a.idealY - b.idealY) || (a.index - b.index));

  // 실제로 충돌이 일어난 연속 클러스터만 자기 클러스터의 원래 평균 y 중심으로 펼친다.
  // 충돌이 없는 라벨은 원래 조각 위치(idealY)에 그대로 둔다.
  type Cluster = { items: DraftLabel<T>[]; startY: number; endY: number };
  const clusters: Cluster[] = [];

  for (const item of sorted) {
    clusters.push({ items: [item], startY: item.idealY, endY: item.idealY });

    while (clusters.length >= 2) {
      const prev = clusters[clusters.length - 2];
      const curr = clusters[clusters.length - 1];
      if (curr.startY >= prev.endY + LABEL_STEP_Y) {
        break;
      }

      const mergedItems = [...prev.items, ...curr.items];
      const meanIdealY = mergedItems.reduce((sum, entry) => sum + entry.idealY, 0) / mergedItems.length;
      const span = (mergedItems.length - 1) * LABEL_STEP_Y;
      const startY = clamp(meanIdealY - span / 2, LABEL_MIN_Y, LABEL_MAX_Y - span);
      clusters.splice(clusters.length - 2, 2, {
        items: mergedItems,
        startY,
        endY: startY + span,
      });
    }
  }

  for (const cluster of clusters) {
    cluster.items.forEach((item, offset) => {
      item.y = cluster.startY + offset * LABEL_STEP_Y;
    });
  }

  // 상·하 경계 최종 안전 보장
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

function computeArcX(side: "left" | "right", y: number, width: number): number {
  const halfW = width / 2;
  const dy = y - PIE_CENTER_Y;
  const arcDx = Math.sqrt(Math.max(0, TARGET_LABEL_RADIUS * TARGET_LABEL_RADIUS - dy * dy));
  const naturalX = side === "left"
    ? PIE_CENTER_X - Math.max(arcDx, 28)
    : PIE_CENTER_X + Math.max(arcDx, 28);

  if (side === "left") {
    return clamp(naturalX, halfW + HORIZONTAL_EDGE_MARGIN, PIE_CENTER_X - halfW - CENTER_DIVIDER_GAP);
  }

  return clamp(naturalX, PIE_CENTER_X + halfW + CENTER_DIVIDER_GAP, PIE_CHART_WIDTH - halfW - HORIZONTAL_EDGE_MARGIN);
}

/**
 * 도넛 외곽 원호를 따라 카테고리 라벨을 자연스럽게 배치하고,
 * 좌·우 반원별 세로 충돌을 해소해 어떤 분포에서도 라벨끼리 겹치지 않도록 계산한다.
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
    const side: "left" | "right" = cos < -1e-6 ? "left" : "right";
    const width = estimateLabelWidth(summary);

    const y = clamp(PIE_CENTER_Y + sin * TARGET_LABEL_RADIUS, LABEL_MIN_Y, LABEL_MAX_Y);
    const anchorX = PIE_CENTER_X + cos * ANCHOR_RADIUS;
    const anchorY = PIE_CENTER_Y + sin * ANCHOR_RADIUS;

    const draft: DraftLabel<T> = {
      index,
      summary,
      side,
      idealY: y,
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

  const isSingleSummary = summaries.length === 1;

  return resolved.map((item) => {
    const x = isSingleSummary ? PIE_CENTER_X : computeArcX(item.side, item.y, item.width);
    const halfW = item.width / 2;
    const halfH = item.height / 2;

    const connectorX = clamp(item.anchorX, x - halfW, x + halfW);
    const connectorY = clamp(item.anchorY, item.y - halfH, item.y + halfH);
    const distanceToLabel = Math.hypot(item.anchorX - connectorX, item.anchorY - connectorY);
    const needsLeaderLine = distanceToLabel > LEADER_LINE_THRESHOLD;
    const bendX = (item.anchorX + connectorX) / 2;

    return {
      ...item.summary,
      side: item.side,
      x,
      y: item.y,
      width: item.width,
      height: item.height,
      leftPercent: (x / PIE_CHART_WIDTH) * 100,
      topPercent: (item.y / PIE_CHART_HEIGHT) * 100,
      anchorX: item.anchorX,
      anchorY: item.anchorY,
      bendX,
      connectorX,
      connectorY,
      needsLeaderLine,
    };
  });
}
