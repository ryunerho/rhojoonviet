const SHEET_SWIPE_SLOP_PX = 10;
const SHEET_SWIPE_DISMISS_DISTANCE_PX = 96;
const SHEET_SWIPE_FLICK_MIN_DISTANCE_PX = 32;
const SHEET_SWIPE_FLICK_VELOCITY_PX_PER_MS = 0.45;
const SHEET_SWIPE_HORIZONTAL_RATIO = 0.65;

export type SheetSwipeDragInput = {
  dx: number;
  dy: number;
  scrollTop: number;
};

export type SheetSwipeDragResult = {
  active: boolean;
  offsetY: number;
};

export type SheetSwipeDismissInput = {
  dx: number;
  dy: number;
  durationMs: number;
  scrollTop: number;
  busy: boolean;
  draft: boolean;
};

export type SheetSwipeDismissDecision = "ignore" | "close" | "confirm-discard";

function isVerticalDownwardSwipe(dx: number, dy: number, scrollTop: number) {
  if (scrollTop > 0 || dy <= 0) {
    return false;
  }

  return Math.abs(dx) <= dy * SHEET_SWIPE_HORIZONTAL_RATIO;
}

/**
 * 바텀 시트를 아래로 끌 때의 시각적 이동량(px)을 계산한다.
 * 가로 스크롤 우세·위쪽 이동·내부 스크롤 최상단 아님·초기 흔들림 구간은 무시한다.
 */
export function measureSheetSwipeDrag({ dx, dy, scrollTop }: SheetSwipeDragInput): SheetSwipeDragResult {
  if (!isVerticalDownwardSwipe(dx, dy, scrollTop) || dy < SHEET_SWIPE_SLOP_PX) {
    return { active: false, offsetY: 0 };
  }

  return { active: true, offsetY: dy - SHEET_SWIPE_SLOP_PX };
}

/**
 * 바텀 시트 스와이프 종료 시 닫기 여부를 판정한다.
 * 거리(96px) 또는 빠른 플릭(32px 이상, 0.45px/ms 이상)을 만족하면 닫고,
 * 미저장 변경(draft)이 있으면 즉시 닫는 대신 버리기 확인 요청으로 분기한다.
 */
export function resolveSheetSwipeDismiss({
  dx,
  dy,
  durationMs,
  scrollTop,
  busy,
  draft,
}: SheetSwipeDismissInput): SheetSwipeDismissDecision {
  if (busy || !isVerticalDownwardSwipe(dx, dy, scrollTop)) {
    return "ignore";
  }

  const reachedDistance = dy >= SHEET_SWIPE_DISMISS_DISTANCE_PX;
  const reachedFlickVelocity = durationMs > 0
    && dy >= SHEET_SWIPE_FLICK_MIN_DISTANCE_PX
    && (dy / durationMs) >= SHEET_SWIPE_FLICK_VELOCITY_PX_PER_MS;

  if (!reachedDistance && !reachedFlickVelocity) {
    return "ignore";
  }

  return draft ? "confirm-discard" : "close";
}
