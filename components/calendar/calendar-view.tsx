"use client";

import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { CalendarBankNotificationList } from "@/components/calendar/calendar-bank-notification-list";
import { CalendarDayDetail } from "@/components/calendar/calendar-day-detail";
import { formatFullAmount } from "@/components/calendar/calendar-format";
import { CalendarMonthGrid } from "@/components/calendar/calendar-month-grid";
import { CalendarQuickAddSheet } from "@/components/calendar/calendar-quick-add-sheet";
import { useBankNotificationQuickRegister } from "@/components/calendar/use-bank-notification-quick-register";
import { useBankNotifications } from "@/components/calendar/use-bank-notifications";
import { useCalendarDayGestures } from "@/components/calendar/use-calendar-day-gestures";
import { TransactionSaveCompletePopup } from "@/components/transactions/transaction-save-complete-popup";
import { TransactionEditSheet } from "@/components/transactions/transaction-edit-sheet";
import { useTransactionEdit } from "@/components/transactions/use-transaction-edit";
import { useMonthlyTransactions } from "@/components/transactions/use-monthly-transactions";
import { useAppSettings } from "@/components/settings/app-settings-provider";
import { CurrencyToggle } from "@/components/ui/currency-toggle";
import { StatusMessage } from "@/components/ui/status-message";
import { addMonths, buildCalendarDays, getCurrentMonthValue, getMonthLabel, getTodayDateValue, isMonthValue } from "@/lib/calendar/date";
import {
  buildDailyColorAverageBasis,
  buildDailyTotals,
  groupTransactionsByDate,
  sumTransactions,
} from "@/lib/calendar/transactions";
import {
  BANK_NOTIFICATION_NOT_PENDING_MESSAGE,
  type PendingBankNotification,
} from "@/lib/bank-notification/pending";
import type { CurrencyCode } from "@/lib/fx/currency";

// 앱이 이보다 오래 가려져 있다가 다시 보이면 이번 달 내역을 다시 불러온다.
const RESUME_RELOAD_AFTER_MS = 60_000;
// "알림을 무시했습니다." 같은 완료 문구는 이만큼 보여 준 뒤 지운다(조회 오류 문구는 남긴다). 삭제 완료는 팝업으로 알린다.
const EDIT_MESSAGE_CLEAR_MS = 3_000;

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
  const dailyTotals = useMemo(() => buildDailyTotals(byDate, currency, ratesToKrw), [byDate, currency, ratesToKrw]);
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

  const gestures = useCalendarDayGestures({
    setSelectedDate,
    setEditMessage,
    setQuickAddAutoFocus,
    setQuickAddDate,
  });
  const { clearScheduledQuickAdd } = gestures;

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
        <CalendarBankNotificationList
          bankNotifications={bankNotifications}
          quickRegister={quickRegister}
          showAllBankNotifications={showAllBankNotifications}
          setShowAllBankNotifications={setShowAllBankNotifications}
          openBankNotification={openBankNotification}
        />
      )}

      <CalendarMonthGrid
        days={days}
        dailyTotals={dailyTotals}
        currency={currency}
        selectedDate={selectedDate}
        dailyAverageBasis={dailyAverageBasis}
        gestures={gestures}
      />

      <CalendarDayDetail
        selectedDate={selectedDate}
        loading={loading}
        selectedTransactions={selectedTransactions}
        selectedTotal={selectedTotal}
        secondaryCurrency={secondaryCurrency}
        selectedSecondaryTotal={selectedSecondaryTotal}
        currency={currency}
        ratesToKrw={ratesToKrw}
        transactionEdit={transactionEdit}
      />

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
