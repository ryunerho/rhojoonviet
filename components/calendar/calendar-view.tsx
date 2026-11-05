"use client";

import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";

import { CalendarQuickAddSheet } from "@/components/calendar/calendar-quick-add-sheet";
import { useBankNotificationQuickRegister } from "@/components/calendar/use-bank-notification-quick-register";
import { useBankNotifications } from "@/components/calendar/use-bank-notifications";
import { TransactionSaveCompletePopup } from "@/components/transactions/transaction-save-complete-popup";
import { TransactionEditSheet } from "@/components/transactions/transaction-edit-sheet";
import { useTransactionEdit } from "@/components/transactions/use-transaction-edit";
import { useMonthlyTransactions } from "@/components/transactions/use-monthly-transactions";
import { useAppSettings } from "@/components/settings/app-settings-provider";
import { CurrencyToggle } from "@/components/ui/currency-toggle";
import { StatusMessage } from "@/components/ui/status-message";
import { addMonths, buildCalendarDays, formatDateLabel, getCurrentMonthValue, getMonthLabel, getTodayDateValue, isMonthValue } from "@/lib/calendar/date";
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
import {
  BANK_NOTIFICATION_KIND_LABELS,
  BANK_NOTIFICATION_NOT_PENDING_MESSAGE,
  type PendingBankNotification,
} from "@/lib/bank-notification/pending";
import { canQuickRegisterBankNotification } from "@/lib/bank-notification/quick-register";
import type { CurrencyCode } from "@/lib/fx/currency";
import { getTransactionDisplayAmount } from "@/lib/transactions/display-amount";
import { formatCurrencyAmount } from "@/lib/fx/currency";

const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
// iPhone은 두 번째 탭의 pointerup 뒤 26~48ms에 dblclick을 보내고, 시트는 그 안에서 연다(Task 32 실기기 기록).
// 이 타이머는 dblclick이 오지 않는 입력 장치용 예비 경로라 dblclick보다 충분히 늦게 둔다.
const QUICK_ADD_OPEN_DELAY_MS = 250;
// 분류 대기가 많아도 달력을 너무 밀어내지 않게 처음에는 이만큼만 보여준다.
const BANK_NOTIFICATION_PREVIEW_COUNT = 3;
// 앱이 이보다 오래 가려져 있다가 다시 보이면 이번 달 내역을 다시 불러온다.
const RESUME_RELOAD_AFTER_MS = 60_000;
// "알림을 무시했습니다." 같은 완료 문구는 이만큼 보여 준 뒤 지운다(조회 오류 문구는 남긴다). 삭제 완료는 팝업으로 알린다.
const EDIT_MESSAGE_CLEAR_MS = 3_000;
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

export function CalendarView() {
  const { selectedCurrency, selectedCurrencyVersion, ratesToKrw } = useAppSettings();
  const [month, setMonth] = useState(getCurrentMonthValue);
  // 설치형 앱은 자정을 넘겨 백그라운드에 남을 수 있어 "오늘"을 상태로 두고 다시 보일 때 갱신한다.
  const [today, setToday] = useState(() => getTodayDateValue());
  const [currencySelection, setCurrencySelection] = useState<{ version: number; currency: CurrencyCode } | null>(null);
  const currency = currencySelection?.version === selectedCurrencyVersion
    ? currencySelection.currency
    : selectedCurrency;
  const [selectedDate, setSelectedDate] = useState<string | null>(() => getTodayDateValue());
  const [editMessage, setEditMessage] = useState("");
  const [quickAddDate, setQuickAddDate] = useState<string | null>(null);
  const [quickAddAutoFocus, setQuickAddAutoFocus] = useState(true);
  const [saveCompleteAction, setSaveCompleteAction] = useState<"saved" | "updated" | "deleted" | null>(null);
  const [bankNotificationDraft, setBankNotificationDraft] = useState<PendingBankNotification | null>(null);
  const [showAllBankNotifications, setShowAllBankNotifications] = useState(false);
  const bankNotifications = useBankNotifications();
  const activeTouchGestureRef = useRef<ActiveTouchGesture | null>(null);
  const longPressTimeoutRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const quickAddOpenTimeoutRef = useRef<number | null>(null);
  const lastTouchTapRef = useRef<CalendarTouchTap | null>(null);
  const lastTouchPointerUpAtRef = useRef(0);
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
      // 저장·수정 완료처럼 팝업을 먼저 띄우고 내역을 다시 불러온다.
      setSaveCompleteAction("deleted");
      await query.reload();
    },
  });

  const message = query.error || editMessage;
  const { loading, supabaseConfigured, transactions } = query;

  const days = useMemo(() => buildCalendarDays(month, today), [month, today]);
  const byDate = useMemo(() => groupTransactionsByDate(transactions), [transactions]);
  const selectedTransactions = selectedDate ? byDate[selectedDate] ?? [] : [];
  const selectedTotal = sumTransactions(selectedTransactions, currency, ratesToKrw);
  // 선택 날짜 합계는 표시 통화를 앞에, 다른 통화(VND면 KRW, KRW면 설정 통화)를 뒤에 함께 보여 준다.
  const secondaryCurrency = currency === "KRW" ? (selectedCurrency === "KRW" ? null : selectedCurrency) : "KRW";
  const selectedSecondaryTotal = secondaryCurrency
    ? sumTransactions(selectedTransactions, secondaryCurrency, ratesToKrw)
    : null;
  const monthTotal = sumTransactions(transactions, currency, ratesToKrw);
  // 월 총 소비 아래에 다른 통화 합계를 함께 보여 준다(화면 환산만, KRW는 저장된 amount_krw 합계).
  const monthSecondaryTotal = secondaryCurrency
    ? sumTransactions(transactions, secondaryCurrency, ratesToKrw)
    : null;
  const dailyAverageBasis = useMemo(
      () => buildDailyColorAverageBasis(byDate, currency, ratesToKrw),
    [byDate, currency, ratesToKrw],
  );

  const { reload: reloadMonth } = query;
  useEffect(() => {
    let hiddenAt = document.visibilityState === "hidden" ? Date.now() : 0;
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }

      const hiddenFor = hiddenAt ? Date.now() - hiddenAt : 0;
      hiddenAt = 0;
      const nextToday = getTodayDateValue();

      if (nextToday !== today) {
        setToday(nextToday);
        // 보고 있던 달이 "이번 달"이었으면 새 이번 달로, 선택이 "오늘"이었으면 새 오늘로 옮긴다.
        if (selectedDate === today) setSelectedDate(nextToday);
        if (month === today.slice(0, 7) && nextToday.slice(0, 7) !== month) {
          setMonth(nextToday.slice(0, 7));
          return; // 달이 바뀌면 새 달을 자동으로 불러온다.
        }
      }

      if (hiddenFor >= RESUME_RELOAD_AFTER_MS) void reloadMonth();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [month, reloadMonth, selectedDate, today]);

  useEffect(() => {
    if (!editMessage) return;
    const timer = window.setTimeout(() => setEditMessage(""), EDIT_MESSAGE_CLEAR_MS);
    return () => window.clearTimeout(timer);
  }, [editMessage]);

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
    const input = document.querySelector<HTMLInputElement>("[data-quick-add-amount]");

    if (!input) return;

    // iPhone은 탭 처리 밖에서 이미 포커스가 간 칸에 다시 focus()하면 키보드만 띄우고 입력을 연결하지 않는다.
    // 한 번 풀었다가 탭 처리 안에서 새로 포커스를 준다.
    if (document.activeElement === input) {
      input.blur();
    }

    input.focus({ preventScroll: true });
  }

  // autoFocus=false: 시트가 탭 처리 밖에서 열려 포커스를 나중에 손을 뗄 때 직접 주는 경우(길게 누르기).
  function openQuickAdd(date: string, autoFocus = true) {
    clearScheduledQuickAdd();
    lastTouchTapRef.current = null;
    setSelectedDate(date);
    setEditMessage("");
    setQuickAddAutoFocus(autoFocus);
    setQuickAddDate(date);
  }

  // iPhone 두 번 탭은 dblclick 처리 안에서만 사용자 동작으로 인정된 채 시트를 열 수 있다.
  // 시트를 즉시 그리고 같은 처리 안에서 금액 칸에 포커스를 줘야 키보드와 입력이 연결된다.
  function openQuickAddWithFocus(date: string) {
    flushSync(() => openQuickAdd(date));
    focusQuickAddAmount();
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
      // 길게 누르기로 이미 열린 시트는 손을 떼는 탭 처리 안에서 포커스를 줘야 iOS 키보드가 뜬다.
      focusQuickAddAmount();
      return;
    }

    if (isCalendarDoubleTap(lastTouchTapRef.current, date, timestamp)) {
      lastTouchTapRef.current = null;
      clearScheduledQuickAdd();
      // iPhone은 곧 오는 dblclick에서 시트를 연다(openQuickAddWithFocus). 이 타이머는 dblclick이 없는 기기용 예비다.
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
      // 누르고 있는 동안 연 시트는 탭 처리 밖이라 여기서 포커스를 주지 않는다. 손을 뗄 때 준다.
      openQuickAdd(gesture.date, false);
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

  function openBankNotification(notification: PendingBankNotification) {
    clearScheduledQuickAdd();
    setEditMessage("");
    setQuickAddDate(null);
    setBankNotificationDraft(notification);
  }

  function finishBankNotification(id: string, nextMessage = "") {
    setBankNotificationDraft(null);
    bankNotifications.remove(id);
    void bankNotifications.reload();
    if (nextMessage) setEditMessage(nextMessage);
  }

  function handleBankNotificationSaved(id: string, date: string) {
    handleQuickAddSaved(date);
    finishBankNotification(id);
  }

  const quickRegister = useBankNotificationQuickRegister({
    onRegistered: (id, date) => handleBankNotificationSaved(id, date),
    onUnavailable: (id, nextMessage) => finishBankNotification(id, nextMessage),
    onError: setEditMessage,
  });

  async function handleBankNotificationDismiss(id: string) {
    const result = await bankNotifications.dismiss(id);
    finishBankNotification(id, result === "dismissed" ? "알림을 무시했습니다." : BANK_NOTIFICATION_NOT_PENDING_MESSAGE);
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
    <div className="space-y-4" data-pull-refresh-draft={Boolean(quickAddDate || bankNotificationDraft || transactionEdit.editingTransaction)} data-pull-refresh-busy={transactionEdit.saving || transactionEdit.deleting || quickRegister.registeringId !== null}>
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
                // 날짜 선택 창의 "지우기" 등으로 칸이 비면 값이 ""가 된다. 그때는 보던 달을 그대로 둔다.
                if (!isMonthValue(event.target.value)) return;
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
            {secondaryCurrency && monthSecondaryTotal !== null && (
              <p data-month-secondary-total className="mt-1 text-xs text-white/80">
                {formatFullAmount(monthSecondaryTotal, secondaryCurrency)}
              </p>
            )}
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

      {bankNotifications.notifications.length > 0 && (
        <section data-bank-notifications className="rounded-md border border-[var(--border)] bg-white p-3">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-semibold text-slate-900">분류 대기</p>
            <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--accent-strong)]">
              {bankNotifications.notifications.length}건
            </span>
          </div>
          {bankNotifications.error && (
            <p className="mb-2 text-xs font-medium text-slate-500">{bankNotifications.error}</p>
          )}
          <div className="space-y-2">
            {(showAllBankNotifications
              ? bankNotifications.notifications
              : bankNotifications.notifications.slice(0, BANK_NOTIFICATION_PREVIEW_COUNT)
            ).map((notification) => {
              const kindLabel = BANK_NOTIFICATION_KIND_LABELS[notification.kind];
              const amountLabel = notification.amountVnd
                ? formatFullAmount(notification.amountVnd, "VND")
                : "금액 확인";
              const memoLabel = notification.memo || kindLabel;
              // 규칙이 카테고리까지 정한 알림은 시트 없이 바로 등록할 수 있다 (Task 78).
              const registrable = canQuickRegisterBankNotification(notification) ? notification : null;
              const registering = quickRegister.registeringId === notification.id;

              return (
                <div key={notification.id} data-bank-notification-row className="flex items-center rounded-md bg-slate-50">
                  <button
                    type="button"
                    disabled={registering}
                    onClick={() => openBankNotification(notification)}
                    aria-label={`${formatDateLabel(notification.spentDate)} ${memoLabel} ${amountLabel}. 분류해서 등록하기`}
                    className="flex min-w-0 flex-1 items-center justify-between px-3 py-3 text-left"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{memoLabel}</p>
                      <p className="truncate text-xs text-slate-500">
                        {formatDateLabel(notification.spentDate)} · {kindLabel}{registrable ? ` · ${registrable.category}` : ""}
                      </p>
                    </div>
                    <p className="ml-3 shrink-0 text-sm font-semibold text-slate-900">{amountLabel}</p>
                  </button>
                  {registrable && (
                    <button
                      type="button"
                      data-bank-notification-register
                      disabled={quickRegister.registeringId !== null}
                      onClick={() => quickRegister.register(registrable)}
                      aria-label={`${formatDateLabel(registrable.spentDate)} ${memoLabel} ${amountLabel} ${registrable.category}. 바로 등록하기`}
                      className="mr-2 h-11 shrink-0 rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-white disabled:bg-slate-300 disabled:text-slate-500"
                    >
                      {registering ? "등록 중" : "등록"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {bankNotifications.notifications.length > BANK_NOTIFICATION_PREVIEW_COUNT && (
            <button
              type="button"
              aria-expanded={showAllBankNotifications}
              onClick={() => setShowAllBankNotifications((current) => !current)}
              className="mt-2 h-11 w-full rounded-md text-xs font-semibold text-[var(--accent-strong)]"
            >
              {showAllBankNotifications ? "접기" : `${bankNotifications.notifications.length}건 모두 보기`}
            </button>
          )}
        </section>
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

      <section className="rounded-md border border-[var(--border)] bg-white p-3">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm font-semibold text-slate-900">
            {selectedDate ? formatDateLabel(selectedDate) : "날짜 선택"}
          </p>
          {loading ? (
            <span className="text-xs text-slate-500">불러오는 중</span>
          ) : selectedTransactions.length > 0 && (
            <span data-selected-day-total className="ml-3 shrink-0 text-xs font-semibold text-slate-600">
              {selectedTransactions.length}건 · {formatFullAmount(selectedTotal, currency)}
              {secondaryCurrency && selectedSecondaryTotal !== null && ` / ${formatFullAmount(selectedSecondaryTotal, secondaryCurrency)}`}
            </span>
          )}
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
          autoFocus={quickAddAutoFocus}
          onClose={() => setQuickAddDate(null)}
          onQueued={handleQuickAddQueued}
          onSaved={handleQuickAddSaved}
        />
      )}

      {bankNotificationDraft && (
        <CalendarQuickAddSheet
          key={`bank-${bankNotificationDraft.id}`}
          initialDate={bankNotificationDraft.spentDate}
          bankNotification={bankNotificationDraft}
          // 금액이 이미 채워져 있어 카테고리만 고르면 된다. 키보드가 칩을 가리지 않게 포커스를 주지 않는다.
          autoFocus={false}
          onClose={() => setBankNotificationDraft(null)}
          onQueued={handleQuickAddQueued}
          onSaved={(date) => handleBankNotificationSaved(bankNotificationDraft.id, date)}
          onDismissBankNotification={() => handleBankNotificationDismiss(bankNotificationDraft.id)}
          onBankNotificationUnavailable={(nextMessage) => finishBankNotification(bankNotificationDraft.id, nextMessage)}
        />
      )}

      {saveCompleteAction && (
        <TransactionSaveCompletePopup
          title={saveCompleteAction === "deleted" ? "삭제 완료" : saveCompleteAction === "updated" ? "수정 완료" : "저장 완료"}
          description={saveCompleteAction === "deleted"
            ? "소비 내역이 삭제되었습니다."
            : saveCompleteAction === "updated"
              ? "소비 내역이 수정되었습니다."
              : "소비 내역이 기록되었습니다."}
          {...(saveCompleteAction === "deleted" ? { icon: Trash2, tone: "danger" as const } : {})}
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
