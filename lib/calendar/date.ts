export type CalendarDay = {
  date: string;
  dayNumber: number;
  isCurrentMonth: boolean;
  isToday: boolean;
};

export function getCurrentMonthValue() {
  const now = new Date();
  return toMonthValue(now.getFullYear(), now.getMonth() + 1);
}

/** 기기 시간대 기준 오늘 날짜("YYYY-MM-DD"). */
export function getTodayDateValue(now = new Date()) {
  return toDateValue(now);
}

export function toMonthValue(year: number, month: number) {
  return `${year}-${`${month}`.padStart(2, "0")}`;
}

export function getMonthLabel(monthValue: string) {
  const [year, month] = monthValue.split("-");
  return `${year}년 ${Number(month)}월`;
}

const WEEKDAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"];

/** "2026-10-30" → "10월 30일 (금)". 올해가 아니면 연도를 앞에 붙인다. 형식이 틀리면 원문을 돌려준다. */
export function formatDateLabel(dateValue: string, now = new Date()) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateValue);

  if (!match) {
    return dateValue;
  }

  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day);

  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return dateValue;
  }

  const label = `${month}월 ${day}일 (${WEEKDAY_LABELS[date.getDay()]})`;
  return year === now.getFullYear() ? label : `${year}년 ${label}`;
}

export function addMonths(monthValue: string, delta: number) {
  const [year, month] = parseMonthValue(monthValue);
  const next = new Date(year, month - 1 + delta, 1);
  return toMonthValue(next.getFullYear(), next.getMonth() + 1);
}

export function getMonthRange(monthValue: string) {
  const [year, month] = parseMonthValue(monthValue);
  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 1);

  return {
    start: toDateValue(start),
    end: toDateValue(end),
  };
}

export function isMonthValue(monthValue: string) {
  if (!/^\d{4}-\d{2}$/.test(monthValue)) {
    return false;
  }

  const [year, month] = monthValue.split("-").map(Number);

  return year >= 1900 && month >= 1 && month <= 12;
}

// today: "오늘" 표시 기준. 앱이 자정을 넘겨 다시 열릴 때 갱신할 수 있게 받는다.
export function buildCalendarDays(monthValue: string, today = getTodayDateValue()) {
  const [year, month] = parseMonthValue(monthValue);
  const firstDay = new Date(year, month - 1, 1);
  const lastDay = new Date(year, month, 0);
  const gridStart = new Date(firstDay);
  const gridEnd = new Date(lastDay);
  gridStart.setDate(firstDay.getDate() - firstDay.getDay());
  gridEnd.setDate(lastDay.getDate() + (6 - lastDay.getDay()));
  const dayCount = Math.round((gridEnd.getTime() - gridStart.getTime()) / 86_400_000) + 1;

  return Array.from({ length: dayCount }, (_, index): CalendarDay => {
    const current = new Date(gridStart);
    current.setDate(gridStart.getDate() + index);

    return {
      date: toDateValue(current),
      dayNumber: current.getDate(),
      isCurrentMonth: current.getMonth() === month - 1,
      isToday: toDateValue(current) === today,
    };
  });
}

function parseMonthValue(monthValue: string) {
  const [year, month] = monthValue.split("-").map(Number);

  if (!year || !month || month < 1 || month > 12) {
    throw new Error("유효하지 않은 월 형식입니다.");
  }

  return [year, month] as const;
}

function toDateValue(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");

  return `${year}-${month}-${day}`;
}
