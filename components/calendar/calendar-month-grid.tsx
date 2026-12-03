"use client";

import { formatFullAmount } from "@/components/calendar/calendar-format";
import type { useCalendarDayGestures } from "@/components/calendar/use-calendar-day-gestures";
import type { CalendarDay } from "@/lib/calendar/date";
import { formatCalendarAmount, getDailyAmountTone } from "@/lib/calendar/transactions";
import type { DailyAmountTone, DailyTotals } from "@/lib/calendar/transactions";
import type { CurrencyCode } from "@/lib/fx/currency";

const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
const DAILY_AMOUNT_TONE_CLASSES: Record<DailyAmountTone, string> = {
  neutral: "bg-[var(--neutral-bg)] text-[var(--neutral-fg)]",
  low: "border border-dashed border-[var(--success-fg)]/60 bg-[var(--success-bg)] text-[var(--success-fg)]",
  normal: "border border-[var(--warning-fg)]/60 bg-[var(--warning-bg)] text-[var(--warning-fg)]",
  high: "border border-[var(--danger-fg)] bg-[var(--danger-bg)] text-[var(--danger-fg)]",
};
const DAILY_AMOUNT_TONE_LABELS: Record<DailyAmountTone, string> = {
  neutral: "",
  low: "평균 대비 낮음",
  normal: "평균 대비 보통",
  high: "평균 대비 높음",
};
const DAILY_AMOUNT_TONE_INDICATORS: Record<DailyAmountTone, string> = {
  neutral: "",
  low: "↓",
  normal: "•",
  high: "↑",
};

type CalendarMonthGridProps = {
  days: CalendarDay[];
  /** 날짜별 합계(거래가 있는 날만). calendar-view가 한 번 계산해 넘긴다. */
  dailyTotals: Record<string, DailyTotals>;
  currency: CurrencyCode;
  selectedDate: string | null;
  dailyAverageBasis: { total: string; dateCount: number };
  gestures: ReturnType<typeof useCalendarDayGestures>;
};

export function CalendarMonthGrid({
  days,
  dailyTotals,
  currency,
  selectedDate,
  dailyAverageBasis,
  gestures,
}: CalendarMonthGridProps) {
  const {
    lastTouchPointerUpAtRef,
    clearLongPressTimer,
    clearTextSelection,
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
      className="select-none overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface)]"
      style={{
        userSelect: "none",
        WebkitUserSelect: "none",
        WebkitTouchCallout: "none",
        touchAction: "manipulation",
      }}
    >
      <div className="grid grid-cols-7 border-b border-[var(--border)] bg-[var(--surface-subtle)] text-center text-[11px] font-semibold text-[var(--text-muted)]">
        {weekdays.map((day) => (
          <div
            key={day}
            className={[
              "py-2",
              day === "일" || day === "토" ? "bg-[var(--danger-bg)] text-[var(--danger-fg)]" : "",
            ].join(" ")}
          >
            {day}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((day, index) => {
          const totals = dailyTotals[day.date];
          const hasTransactions = Boolean(totals);
          const dailyTotal = totals?.total ?? "0";
          const colorBasisTotal = totals?.colorBasisTotal ?? "0";
          const isSelected = day.date === selectedDate;
          const isWeekendColumn = index % 7 === 0 || index % 7 === 6;
          const amountTone = getDailyAmountTone(
            colorBasisTotal,
            dailyAverageBasis.total,
            dailyAverageBasis.dateCount,
          );
          const toneLabel = day.isCurrentMonth ? DAILY_AMOUNT_TONE_LABELS[amountTone] : "";
          const toneIndicator = day.isCurrentMonth ? DAILY_AMOUNT_TONE_INDICATORS[amountTone] : "";
          const displayAmountToneClass = day.isCurrentMonth
            ? DAILY_AMOUNT_TONE_CLASSES[amountTone]
            : "bg-[var(--neutral-bg)] text-[var(--neutral-fg)] opacity-75";

          return (
            <button
              key={day.date}
              type="button"
              aria-pressed={isSelected}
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
              onContextMenu={(event) => {
                event.preventDefault();
                clearTextSelection();
              }}
              onDragStart={(event) => event.preventDefault()}
              className={[
                "flex min-h-16 select-none flex-col items-start border-b border-r border-[var(--border)] p-1 text-left transition focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--focus-ring)]",
                getDayCellBackgroundClass(day.isCurrentMonth, isWeekendColumn, day.isToday),
                isSelected ? "ring-2 ring-inset ring-[var(--accent-strong)]" : "",
              ].join(" ")}
              aria-label={`${day.date}${day.isToday ? ", 오늘" : ""}${hasTransactions ? `, ${formatFullAmount(dailyTotal, currency)}${toneLabel ? `, ${toneLabel}` : ""}` : ", 거래 기록 없음"}. 날짜 선택`}
              style={{
                userSelect: "none",
                WebkitUserSelect: "none",
                WebkitTouchCallout: "none",
                touchAction: "manipulation",
              }}
            >
              <span
                className={[
                  "inline-flex h-6 max-w-full items-center gap-0.5 whitespace-nowrap rounded-md px-0.5 text-xs font-semibold leading-none tabular-nums",
                  day.isToday
                    ? "text-[var(--warning-fg)]"
                    : day.isCurrentMonth
                      ? "text-[var(--foreground)]"
                      : "text-[var(--text-muted)] opacity-75",
                ].join(" ")}
              >
                <span>{day.dayNumber}</span>
                {day.isToday && (
                  <span className="inline-flex shrink-0 rounded bg-[var(--warning-fg)] px-1 py-0.5 text-[11px] font-semibold leading-none text-[var(--warning-bg)]">
                    오늘
                  </span>
                )}
              </span>
              {hasTransactions && (
                <div className="mt-1 w-full min-w-0">
                  <p
                    data-amount-tone={day.isCurrentMonth ? amountTone : "outside"}
                    className={[
                      "block w-full max-w-full overflow-hidden text-ellipsis whitespace-nowrap rounded px-px text-center text-[11px] font-semibold leading-4 tabular-nums tracking-[-0.02em]",
                      displayAmountToneClass,
                    ].join(" ")}
                    title={formatFullAmount(dailyTotal, currency)}
                  >
                    {toneLabel && <span className="sr-only">{toneLabel} </span>}
                    {toneIndicator && (
                      <span aria-hidden="true" className="mr-0.5">
                        {toneIndicator}
                      </span>
                    )}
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
    return "bg-[var(--warning-bg)] text-[var(--warning-fg)]";
  }

  if (!isCurrentMonth) {
    return "bg-[var(--surface-subtle)] text-[var(--text-muted)]";
  }

  if (isWeekendColumn) {
    return "bg-[var(--danger-bg)]/45 text-[var(--foreground)]";
  }

  return "bg-[var(--surface)] text-[var(--foreground)]";
}
