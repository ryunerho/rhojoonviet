"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type TouchEvent } from "react";
import { flushSync } from "react-dom";

import { CalendarQuickAddSheet } from "@/components/calendar/calendar-quick-add-sheet";
import { TransactionSaveCompletePopup } from "@/components/transactions/transaction-save-complete-popup";
import { TransactionEditSheet } from "@/components/transactions/transaction-edit-sheet";
import { useTransactionEdit } from "@/components/transactions/use-transaction-edit";
import { useMonthlyTransactions } from "@/components/transactions/use-monthly-transactions";
import { useAppSettings } from "@/components/settings/app-settings-provider";
import { CurrencyToggle } from "@/components/ui/currency-toggle";
import { StatusMessage } from "@/components/ui/status-message";
import { addMonths, buildCalendarDays, formatDateLabel, getCurrentMonthValue, getMonthLabel } from "@/lib/calendar/date";
import {
  hasCalendarTouchMoved,
  isCalendarDoubleTap,
  type CalendarTouchTap,
} from "@/lib/calendar/touch-gesture";
import {
  buildDailyColorAverageBasis,
  filterDailyColorBasisTransactions,
  formatCalendarAmount,
  getDailyAmountTone,
  groupTransactionsByDate,
  sumTransactions,
  sumColorBasisAmounts,
} from "@/lib/calendar/transactions";
import type { DailyAmountTone } from "@/lib/calendar/transactions";
import type { CurrencyCode } from "@/lib/fx/currency";
import { getTransactionDisplayAmount } from "@/lib/transactions/display-amount";
import { formatCurrencyAmount } from "@/lib/fx/currency";

const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
const QUICK_ADD_OPEN_DELAY_MS = 80;
const DAILY_AMOUNT_TONE_CLASSES: Record<DailyAmountTone, string> = {
  neutral: "text-slate-400",
  low: "bg-emerald-50 text-emerald-600",
  normal: "bg-amber-50 text-amber-600",
  high: "bg-red-50 text-red-600",
};

type ActiveTouchGesture = {
  date: string;
  moved: boolean;
  pointerId: number;
  startX: number;
  startY: number;
};

type PendingTouchEnd = { type: "open"; date: string } | { type: "focus" };

export function CalendarView() {
  const { selectedCurrency, selectedCurrencyVersion, ratesToKrw } = useAppSettings();
  const [month, setMonth] = useState(getCurrentMonthValue);
  const [currencySelection, setCurrencySelection] = useState<{ version: number; currency: CurrencyCode } | null>(null);
  const currency = currencySelection?.version === selectedCurrencyVersion
    ? currencySelection.currency
    : selectedCurrency;
  const [selectedDate, setSelectedDate] = useState<string | null>(getTodayDateValue);
  const [editMessage, setEditMessage] = useState("");
  const [quickAddDate, setQuickAddDate] = useState<string | null>(null);
  const [saveCompleteAction, setSaveCompleteAction] = useState<"saved" | "updated" | null>(null);
  const activeTouchGestureRef = useRef<ActiveTouchGesture | null>(null);
  const longPressTimeoutRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const quickAddOpenTimeoutRef = useRef<number | null>(null);
  const lastTouchTapRef = useRef<CalendarTouchTap | null>(null);
  const lastTouchPointerUpAtRef = useRef(0);
  const pendingTouchEndRef = useRef<PendingTouchEnd | null>(null);
  const query = useMonthlyTransactions({
    errorMessage: "달력 데이터를 불러오지 못했습니다.",
    url: `/api/transactions/calendar?month=${month}`,
  });
  const transactionEdit = useTransactionEdit({
    onMessage: setEditMessage,
    onSaved: ({ next }) => {
      setSelectedDate(next.spentDate);
      const nextMonth = next.spentDate.slice(0, 7);

      if (nextMonth !== month) {
        setMonth(nextMonth);
      } else {
        // 낙관적 캐시에 이미 반영되어 있으므로 재조회 응답을 기다리지 않는다.
        void query.reload();
      }

      setSaveCompleteAction("updated");
    },
    onDeleted: async () => {
      await query.reload();
      setEditMessage("삭제 완료");
    },
  });

  const message = query.error || editMessage;
  const { loading, supabaseConfigured, transactions } = query;

  const days = useMemo(() => buildCalendarDays(month), [month]);
  const byDate = useMemo(() => groupTransactionsByDate(transactions), [transactions]);
  const selectedTransactions = selectedDate ? byDate[selectedDate] ?? [] : [];
  const monthTotal = sumTransactions(transactions, currency, ratesToKrw);
  const dailyAverageBasis = useMemo(
      () => buildDailyColorAverageBasis(byDate, currency, ratesToKrw),
    [byDate, currency, ratesToKrw],
  );

  useEffect(() => () => {
    if (longPressTimeoutRef.current) {
      window.clearTimeout(longPressTimeoutRef.current);
    }

    if (quickAddOpenTimeoutRef.current) {
      window.clearTimeout(quickAddOpenTimeoutRef.current);
    }
  }, []);

  function clearLongPressTimer() {
    if (longPressTimeoutRef.current) {
      window.clearTimeout(longPressTimeoutRef.current);
      longPressTimeoutRef.current = null;
    }
  }

  function clearTextSelection() {
    window.getSelection()?.removeAllRanges();
  }

  function clearScheduledQuickAdd() {
    if (quickAddOpenTimeoutRef.current) {
      window.clearTimeout(quickAddOpenTimeoutRef.current);
      quickAddOpenTimeoutRef.current = null;
    }
  }

  function focusQuickAddAmount() {
    document.querySelector<HTMLInputElement>("[data-quick-add-amount]")?.focus({ preventScroll: true });
  }

  function clearPendingTouchEnd() {
    pendingTouchEndRef.current = null;
  }

  // iOS는 touchend 처리 안에서 동기로 준 포커스에만 키보드를 띄운다.
  // 그래서 시트를 이 안에서 바로 그리고 금액 칸에 직접 포커스를 준다.
  // 기본 동작(뒤따르는 click)을 막아 손가락 아래의 시트 칸이 포커스를 가져가지 않게 한다.
  function handleTouchEnd(event: TouchEvent<HTMLButtonElement>) {
    const pending = pendingTouchEndRef.current;
    pendingTouchEndRef.current = null;

    if (!pending) {
      return;
    }

    event.preventDefault();

    if (pending.type === "open") {
      flushSync(() => openQuickAdd(pending.date));
    }

    focusQuickAddAmount();
  }

  function openQuickAdd(date: string) {
    clearScheduledQuickAdd();
    lastTouchTapRef.current = null;
    setSelectedDate(date);
    setEditMessage("");
    setQuickAddDate(date);
  }

  function handleSelectDate(date: string) {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }

    setSelectedDate(date);
  }

  function handleTouchDateRelease(date: string, timestamp: number) {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      lastTouchTapRef.current = null;
      // 길게 누르기로 이미 열린 시트는 이어지는 touchend에서 금액 칸에 포커스를 준다.
      pendingTouchEndRef.current = { type: "focus" };
      return;
    }

    if (isCalendarDoubleTap(lastTouchTapRef.current, date, timestamp)) {
      lastTouchTapRef.current = null;
      clearScheduledQuickAdd();
      // 이어지는 touchend에서 시트를 바로 연다. 타이머는 touchend가 오지 않는 입력 장치용이다.
      pendingTouchEndRef.current = { type: "open", date };
      quickAddOpenTimeoutRef.current = window.setTimeout(() => {
        quickAddOpenTimeoutRef.current = null;
        openQuickAdd(date);
      }, QUICK_ADD_OPEN_DELAY_MS);
      return;
    }

    lastTouchTapRef.current = { date, timestamp };
    setSelectedDate(date);
  }

  function startTouchGesture(
    date: string,
    pointerId: number,
    clientX: number,
    clientY: number,
  ) {
    longPressTriggeredRef.current = false;
    clearLongPressTimer();
    clearPendingTouchEnd();
    activeTouchGestureRef.current = {
      date,
      moved: false,
      pointerId,
      startX: clientX,
      startY: clientY,
    };
    longPressTimeoutRef.current = window.setTimeout(() => {
      const gesture = activeTouchGestureRef.current;

      if (!gesture || gesture.pointerId !== pointerId || gesture.moved) {
        return;
      }

      longPressTriggeredRef.current = true;
      openQuickAdd(gesture.date);
    }, 550);
  }

  function updateTouchGesture(pointerId: number, clientX: number, clientY: number) {
    const gesture = activeTouchGestureRef.current;

    if (!gesture || gesture.pointerId !== pointerId || gesture.moved) {
      return;
    }

    if (hasCalendarTouchMoved(gesture.startX, gesture.startY, clientX, clientY)) {
      gesture.moved = true;
      lastTouchTapRef.current = null;
      clearLongPressTimer();
    }
  }

  function finishTouchGesture(pointerId: number) {
    const gesture = activeTouchGestureRef.current;

    if (!gesture || gesture.pointerId !== pointerId) {
      return false;
    }

    activeTouchGestureRef.current = null;

    if (gesture.moved) {
      longPressTriggeredRef.current = false;
      lastTouchTapRef.current = null;
      return false;
    }

    return true;
  }

  function cancelTouchGesture(pointerId: number) {
    if (activeTouchGestureRef.current?.pointerId === pointerId) {
      activeTouchGestureRef.current = null;
    }

    longPressTriggeredRef.current = false;
    lastTouchTapRef.current = null;
    clearLongPressTimer();
    clearPendingTouchEnd();
  }

  function handleQuickAddSaved(date: string) {
    setSelectedDate(date);
    const nextMonth = date.slice(0, 7);

    if (nextMonth !== month) {
      setMonth(nextMonth);
    } else {
      // 낙관적 캐시에 이미 반영되어 있으므로 재조회 응답을 기다리지 않는다.
      void query.reload();
    }

    setQuickAddDate(null);
    setSaveCompleteAction("saved");
    setEditMessage("");
  }

  function handleQuickAddQueued(date: string) {
    setSelectedDate(date);
    const nextMonth = date.slice(0, 7);

    if (nextMonth !== month) {
      setMonth(nextMonth);
    }

    setQuickAddDate(null);
    setEditMessage("");
  }

  return (
    <div className="space-y-4" data-pull-refresh-draft={Boolean(quickAddDate || transactionEdit.editingTransaction)} data-pull-refresh-busy={transactionEdit.saving || transactionEdit.deleting}>
      <header className="rounded-md bg-[var(--accent)] px-4 pb-4 pt-3 text-white">
        <div className="mb-4 flex items-center justify-between">
          <button
            type="button"
            aria-label="이전 월"
            onClick={() => {
              setSelectedDate(null);
              setMonth((current) => addMonths(current, -1));
            }}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-white/15"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <label className="min-w-0 flex-1 px-3 text-center">
            <span className="sr-only">달력 조회 월</span>
            <input
              type="month"
              value={month}
              onChange={(event) => {
                setSelectedDate(null);
                setMonth(event.target.value);
              }}
              className="h-11 w-full max-w-40 min-w-0 rounded-md border border-white/30 bg-white/10 px-2 py-1 text-center text-[11px] font-semibold leading-none text-white outline-none"
            />
          </label>
          <button
            type="button"
            aria-label="다음 월"
            onClick={() => {
              setSelectedDate(null);
              setMonth((current) => addMonths(current, 1));
            }}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-white/15"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-white/75">{getMonthLabel(month)} 총 소비</p>
            <p className="mt-1 break-words text-2xl font-semibold">
              {formatFullAmount(monthTotal, currency)}
            </p>
          </div>
          <CurrencyToggle
            currency={currency}
            options={selectedCurrency === "KRW" ? ["KRW"] : [selectedCurrency, "KRW"]}
            onChange={(nextCurrency) => setCurrencySelection({ version: selectedCurrencyVersion, currency: nextCurrency })}
          />
        </div>
      </header>

      {!supabaseConfigured && (
        <StatusMessage tone="info" size="xs">
          Supabase 환경변수가 없어 빈 달력을 표시합니다.
        </StatusMessage>
      )}

      {message && (
        <div className="rounded-md bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700">
          {message}
        </div>
      )}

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
                onTouchEnd={handleTouchEnd}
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
                  openQuickAdd(day.date);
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

      <section className="rounded-md border border-[var(--border)] bg-white p-3">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm font-semibold text-slate-900">
            {selectedDate ? formatDateLabel(selectedDate) : "날짜 선택"}
          </p>
          {loading && <span className="text-xs text-slate-500">불러오는 중</span>}
        </div>

        {selectedTransactions.length === 0 ? (
          <p className="rounded-md bg-slate-50 p-3 text-sm text-slate-500">
            선택한 날짜의 소비 내역이 없습니다.
          </p>
        ) : (
          <div className="space-y-2">
            {selectedTransactions.map((transaction) => (
              <button
                key={transaction.id}
                type="button"
                onClick={() => transactionEdit.openEdit(transaction)}
                className="flex w-full items-center justify-between rounded-md bg-slate-50 px-3 py-3 text-left"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">{transaction.category}</p>
                  <p className="truncate text-xs text-slate-500">{transaction.memo || "메모 없음"}</p>
                </div>
                <p className="ml-3 shrink-0 text-sm font-semibold text-slate-900">
                  {formatFullAmount(getTransactionDisplayAmount(transaction, currency, ratesToKrw), currency)}
                </p>
              </button>
            ))}
          </div>
        )}
      </section>

      {quickAddDate && (
        <CalendarQuickAddSheet
          key={quickAddDate}
          initialDate={quickAddDate}
          onClose={() => setQuickAddDate(null)}
          onQueued={handleQuickAddQueued}
          onSaved={handleQuickAddSaved}
        />
      )}

      {saveCompleteAction && (
        <TransactionSaveCompletePopup
          title={saveCompleteAction === "updated" ? "수정 완료" : "저장 완료"}
          description={saveCompleteAction === "updated"
            ? "소비 내역이 수정되었습니다."
            : "소비 내역이 기록되었습니다."}
          onClose={() => setSaveCompleteAction(null)}
        />
      )}

      {transactionEdit.editingTransaction && (
        <TransactionEditSheet
          transaction={transactionEdit.editingTransaction}
          saving={transactionEdit.saving}
          deleting={transactionEdit.deleting}
          onClose={transactionEdit.closeEdit}
          onSave={transactionEdit.saveEdit}
          onDelete={transactionEdit.deleteEdit}
        />
      )}
    </div>
  );
}

function formatFullAmount(value: string, currency: CurrencyCode) {
  return formatCurrencyAmount(value, currency);
}

function getTodayDateValue() {
  const date = new Date();
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");

  return `${year}-${month}-${day}`;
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
