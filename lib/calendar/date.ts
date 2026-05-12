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

export function toMonthValue(year: number, month: number) {
  return `${year}-${`${month}`.padStart(2, "0")}`;
}

export function getMonthLabel(monthValue: string) {
  const [year, month] = monthValue.split("-");
  return `${year}년 ${Number(month)}월`;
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

export function buildCalendarDays(monthValue: string) {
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
      isToday: toDateValue(current) === toDateValue(new Date()),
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
