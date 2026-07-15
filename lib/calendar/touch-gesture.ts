export const CALENDAR_DOUBLE_TAP_WINDOW_MS = 350;
export const CALENDAR_TOUCH_MOVE_TOLERANCE_PX = 10;

export type CalendarTouchTap = {
  date: string;
  timestamp: number;
};

export function hasCalendarTouchMoved(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number,
  tolerance = CALENDAR_TOUCH_MOVE_TOLERANCE_PX,
) {
  const deltaX = currentX - startX;
  const deltaY = currentY - startY;

  return (deltaX * deltaX) + (deltaY * deltaY) >= tolerance * tolerance;
}

export function isCalendarDoubleTap(
  previousTap: CalendarTouchTap | null,
  date: string,
  timestamp: number,
  windowMs = CALENDAR_DOUBLE_TAP_WINDOW_MS,
) {
  if (!previousTap || previousTap.date !== date) {
    return false;
  }

  const elapsed = timestamp - previousTap.timestamp;
  return elapsed >= 0 && elapsed <= windowMs;
}
