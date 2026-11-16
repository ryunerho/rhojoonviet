"use client";

import { formatFullAmount } from "@/components/calendar/calendar-format";
import type { useCalendarDayGestures } from "@/components/calendar/use-calendar-day-gestures";
import type { CalendarDay } from "@/lib/calendar/date";
import {
  filterDailyColorBasisTransactions,
  formatCalendarAmount,
  getDailyAmountTone,
  sumTransactions,
  sumColorBasisAmounts,
} from "@/lib/calendar/transactions";
import type { DailyAmountTone } from "@/lib/calendar/transactions";
import type { CurrencyCode } from "@/lib/fx/currency";
import type { CalendarTransaction } from "@/types/calendar";

const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
const DAILY_AMOUNT_TONE_CLASSES: Record<DailyAmountTone, string> = {
  neutral: "text-slate-400",
  low: "bg-emerald-50 text-emerald-600",
  normal: "bg-amber-50 text-amber-600",
  high: "bg-red-50 text-red-600",
};

type CalendarMonthGridProps = {
  days: CalendarDay[];
  byDate: Record<string, CalendarTransaction[]>;
  currency: CurrencyCode;
  ratesToKrw: Record<string, string>;
  selectedDate: string | null;
  dailyAverageBasis: { total: string; dateCount: number };
  gestures: ReturnType<typeof useCalendarDayGestures>;
};

export function CalendarMonthGrid({
  days,
  byDate,
  currency,
  ratesToKrw,
  selectedDate,
  dailyAverageBasis,
  gestures,
}: CalendarMonthGridProps) {
  const {
    lastTouchPointerUpAtRef,
    clearLongPressTimer,
    clearTextSelection,
    openQuickAdd,
    openQuickAddWithFocus,
    handleSelectDate,
    handleTouchDateRelease,
    startTouchGesture,
    updateTouchGesture,
    finishTouchGesture,
    cancelTouchGesture,
  } = gestures;

  return (
    <section
      className="select-none overflow-hidden rounded-md border border-[var(--border)] bg-white"
      style={{
        userSelect: "none",
        WebkitUserSelect: "none",
        WebkitTouchCallout: "none",
        touchAction: "manipulation",
      }}
    >
      <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50 text-center text-[11px] font-semibold text-slate-500">
        {weekdays.map((day) => (
          <div
            key={day}
            className={[
              "py-2",
              day === "일" || day === "토" ? "bg-red-50 text-red-600" : "",
            ].join(" ")}
          >
            {day}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((day, index) => {
          const dailyTransactions = byDate[day.date] ?? [];
          const dailyTotal = sumTransactions(dailyTransactions, currency, ratesToKrw);
          const colorBasisTotal = sumColorBasisAmounts(
            filterDailyColorBasisTransactions(dailyTransactions),
            currency,
            ratesToKrw,
          );
          const isSelected = day.date === selectedDate;
          const isWeekendColumn = index % 7 === 0 || index % 7 === 6;
          const amountToneClass = DAILY_AMOUNT_TONE_CLASSES[getDailyAmountTone(
            colorBasisTotal,
            dailyAverageBasis.total,
            dailyAverageBasis.dateCount,
          )];
          const displayAmountToneClass = day.isCurrentMonth
            ? amountToneClass
            : "bg-slate-300/70 text-slate-600 opacity-70";

          return (
            <button
              key={day.date}
              type="button"
              onPointerDown={(event) => {
                if (event.pointerType !== "mouse") {
                  clearTextSelection();
                  startTouchGesture(
                    day.date,
                    event.pointerId,
                    event.clientX,
                    event.clientY,
                  );
                }
              }}
              onPointerMove={(event) => {
                if (event.pointerType !== "mouse") {
                  updateTouchGesture(event.pointerId, event.clientX, event.clientY);
                }
              }}
              onPointerUp={(event) => {
                if (event.pointerType !== "mouse") {
                  clearTextSelection();
                  lastTouchPointerUpAtRef.current = event.timeStamp;
                  clearLongPressTimer();

                  if (!finishTouchGesture(event.pointerId)) {
                    return;
                  }

                  handleTouchDateRelease(day.date, event.timeStamp);
                  return;
                }

                clearLongPressTimer();
              }}
              onPointerCancel={(event) => {
                clearTextSelection();
                cancelTouchGesture(event.pointerId);
              }}
              onClick={(event) => {
                if (
                  lastTouchPointerUpAtRef.current > 0
                  && event.timeStamp - lastTouchPointerUpAtRef.current < 500
                ) {
                  return;
                }

                handleSelectDate(day.date);
              }}
              onDoubleClick={(event) => {
                event.preventDefault();
                clearLongPressTimer();
                openQuickAddWithFocus(day.date);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  openQuickAdd(day.date);
                }
              }}
              onContextMenu={(event) => {
                event.preventDefault();
                clearTextSelection();
              }}
              onDragStart={(event) => event.preventDefault()}
              className={[
                "flex min-h-16 select-none flex-col items-start border-b border-r border-slate-100 p-1 text-left transition",
                getDayCellBackgroundClass(day.isCurrentMonth, isWeekendColumn, day.isToday),
                isSelected ? "ring-2 ring-inset ring-[var(--accent)]" : "",
              ].join(" ")}
              aria-label={`${day.date}${dailyTransactions.length > 0 ? `, ${formatFullAmount(dailyTotal, currency)}` : ", 소비 내역 없음"}. 소비 입력 열기`}
              style={{
                userSelect: "none",
                WebkitUserSelect: "none",
                WebkitTouchCallout: "none",
                touchAction: "manipulation",
              }}
            >
              <span
                className={[
                  "inline-flex h-6 max-w-full items-center gap-0.5 whitespace-nowrap rounded-md px-0.5 text-xs font-semibold leading-none",
                  day.isToday
                    ? "text-yellow-950"
                    : day.isCurrentMonth
                      ? "text-slate-600"
                      : "text-slate-500 opacity-70",
                ].join(" ")}
              >
                <span>{day.dayNumber}</span>
                {day.isToday && (
                  <span className="inline-flex shrink-0 rounded bg-yellow-200 px-0.5 text-[10px] font-semibold leading-3 text-yellow-900">
                    오늘
                  </span>
                )}
              </span>
              {dailyTransactions.length > 0 && (
                <div className="mt-1 w-full min-w-0">
                  <p
                    className={[
                      "block w-full max-w-full overflow-hidden text-ellipsis whitespace-nowrap rounded px-px text-center text-[10px] font-semibold leading-4 tracking-[-0.02em]",
                      displayAmountToneClass,
                    ].join(" ")}
                    title={formatFullAmount(dailyTotal, currency)}
                  >
                    {formatCalendarAmount(dailyTotal, currency)}
                  </p>
                </div>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function getDayCellBackgroundClass(isCurrentMonth: boolean, isWeekendColumn: boolean, isToday: boolean) {
  if (isToday) {
    return "border-yellow-300 bg-yellow-100 text-yellow-950";
  }

  if (!isCurrentMonth) {
    return "bg-slate-200/80 text-slate-500 saturate-50";
  }

  if (isWeekendColumn) {
    return "bg-red-50/40";
  }

  return "bg-white";
}
