"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { TransactionEditSheet } from "@/components/transactions/transaction-edit-sheet";
import { useTransactionEdit } from "@/components/transactions/use-transaction-edit";
import { CurrencyToggle } from "@/components/ui/currency-toggle";
import { StatusMessage } from "@/components/ui/status-message";
import { addMonths, buildCalendarDays, getCurrentMonthValue, getMonthLabel } from "@/lib/calendar/date";
import { groupTransactionsByDate, formatCalendarAmount, sumTransactions } from "@/lib/calendar/transactions";
import type { CurrencyCode } from "@/lib/fx/currency";
import { formatIntegerAmount } from "@/lib/fx/money";
import type { CalendarMonthResponse, CalendarTransaction } from "@/types/calendar";
import type { SpendingCategory } from "@/types/transactions";

const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
const COLOR_EXCLUDED_CATEGORY: SpendingCategory = "주거";

export function CalendarView() {
  const [month, setMonth] = useState(getCurrentMonthValue);
  const [currency, setCurrency] = useState<CurrencyCode>("VND");
  const [transactions, setTransactions] = useState<CalendarTransaction[]>([]);
  const [selectedDate, setSelectedDate] = useState<string | null>(getTodayDateValue);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [supabaseConfigured, setSupabaseConfigured] = useState(true);
  const transactionEdit = useTransactionEdit({
    onMessage: setMessage,
    onSaved: async ({ next }) => {
      setSelectedDate(next.spentDate);
      const nextMonth = next.spentDate.slice(0, 7);

      if (nextMonth !== month) {
        setMonth(nextMonth);
      } else {
        await reloadMonth(month, setTransactions, setSupabaseConfigured);
      }

      setMessage("수정 완료");
    },
    onDeleted: async () => {
      await reloadMonth(month, setTransactions, setSupabaseConfigured);
      setMessage("삭제 완료");
    },
  });

  useEffect(() => {
    let ignore = false;

    async function loadCalendar() {
      setLoading(true);
      setMessage("");

      try {
        const response = await fetch(`/api/transactions/calendar?month=${month}`, {
          cache: "no-store",
        });
        const payload = (await response.json()) as CalendarMonthResponse | { error?: string };

        if (!response.ok) {
          throw new Error("error" in payload ? payload.error : "달력 데이터를 불러오지 못했습니다.");
        }

        if (!ignore && "transactions" in payload) {
          setTransactions(payload.transactions);
          setSupabaseConfigured(payload.supabaseConfigured);
        }
      } catch (error) {
        if (!ignore) {
          setMessage(error instanceof Error ? error.message : "달력 데이터를 불러오지 못했습니다.");
          setTransactions([]);
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadCalendar();

    return () => {
      ignore = true;
    };
  }, [month]);

  const days = useMemo(() => buildCalendarDays(month), [month]);
  const byDate = useMemo(() => groupTransactionsByDate(transactions), [transactions]);
  const selectedTransactions = selectedDate ? byDate[selectedDate] ?? [] : [];
  const monthTotal = sumTransactions(transactions, currency);
  const dailyAverageBasis = useMemo(() => {
    const dailyTotals = Object.values(byDate)
      .map((dailyTransactions) => sumTransactions(filterColorBasisTransactions(dailyTransactions), currency))
      .filter((total) => total !== "0");

    return {
      monthTotal: sumAmountStrings(dailyTotals),
      activeDateCount: dailyTotals.length,
    };
  }, [byDate, currency]);

  return (
    <div className="space-y-4">
      <header className="rounded-md bg-[var(--accent)] px-4 pb-4 pt-3 text-white">
        <div className="mb-4 flex items-center justify-between">
          <button
            type="button"
            aria-label="이전 월"
            onClick={() => {
              setSelectedDate(null);
              setMonth((current) => addMonths(current, -1));
            }}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-white/15"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <label className="min-w-0 flex-1 px-3 text-center">
            <input
              type="month"
              value={month}
              onChange={(event) => {
                setSelectedDate(null);
                setMonth(event.target.value);
              }}
              className="h-9 w-full max-w-40 min-w-0 rounded-md border border-white/30 bg-white/10 px-2 py-1 text-center text-[11px] font-semibold leading-none text-white outline-none"
            />
          </label>
          <button
            type="button"
            aria-label="다음 월"
            onClick={() => {
              setSelectedDate(null);
              setMonth((current) => addMonths(current, 1));
            }}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-white/15"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-xs text-white/75">{getMonthLabel(month)} 총 소비</p>
            <p className="mt-1 text-2xl font-semibold">
              {formatFullAmount(monthTotal, currency)}
            </p>
          </div>
          <CurrencyToggle currency={currency} onChange={setCurrency} />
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

      <section className="overflow-hidden rounded-md border border-[var(--border)] bg-white">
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
            const dailyTotal = sumTransactions(dailyTransactions, currency);
            const colorBasisTotal = sumTransactions(filterColorBasisTransactions(dailyTransactions), currency);
            const isSelected = day.date === selectedDate;
            const isWeekendColumn = index % 7 === 0 || index % 7 === 6;
            const amountToneClass = getDailyAmountToneClass(
              colorBasisTotal,
              dailyAverageBasis.monthTotal,
              dailyAverageBasis.activeDateCount,
            );
            const displayAmountToneClass = day.isCurrentMonth
              ? amountToneClass
              : "bg-slate-300/70 text-slate-600 opacity-70";

            return (
              <button
                key={day.date}
                type="button"
                onClick={() => setSelectedDate(day.date)}
                className={[
                  "flex min-h-16 flex-col items-start border-b border-r border-slate-100 p-1 text-left transition",
                  getDayCellBackgroundClass(day.isCurrentMonth, isWeekendColumn),
                  isSelected ? "ring-2 ring-inset ring-[var(--accent)]" : "",
                ].join(" ")}
              >
                <span
                  className={[
                    "inline-flex h-6 min-w-6 items-center justify-start rounded-md px-1 text-xs font-semibold",
                    day.isToday
                      ? "bg-[var(--accent-soft)] text-[var(--accent-strong)]"
                      : day.isCurrentMonth
                        ? "text-slate-600"
                        : "text-slate-500 opacity-70",
                  ].join(" ")}
                >
                  {day.dayNumber}
                </span>
                {dailyTransactions.length > 0 && (
                  <div className="mt-1 w-full min-w-0">
                    <p
                      className={[
                        "block w-full max-w-full overflow-hidden whitespace-nowrap rounded px-px text-center text-[9px] font-semibold leading-4 tracking-[-0.02em]",
                        displayAmountToneClass,
                      ].join(" ")}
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
            {selectedDate ?? "날짜 선택"}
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
                  {formatFullAmount(currency === "VND" ? transaction.amountVnd : transaction.amountKrw, currency)}
                </p>
              </button>
            ))}
          </div>
        )}
      </section>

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

async function reloadMonth(
  month: string,
  setTransactions: (transactions: CalendarTransaction[]) => void,
  setSupabaseConfigured: (configured: boolean) => void,
) {
  const response = await fetch(`/api/transactions/calendar?month=${month}`, {
    cache: "no-store",
  });
  const payload = (await response.json()) as CalendarMonthResponse;

  if (response.ok) {
    setTransactions(payload.transactions);
    setSupabaseConfigured(payload.supabaseConfigured);
  }
}

function formatFullAmount(value: string, currency: CurrencyCode) {
  return `${formatIntegerAmount(value)} ${currency}`;
}

function getTodayDateValue() {
  const date = new Date();
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function filterColorBasisTransactions(transactions: CalendarTransaction[]) {
  return transactions.filter((transaction) => transaction.category !== COLOR_EXCLUDED_CATEGORY);
}

function sumAmountStrings(amounts: string[]) {
  return amounts.reduce((total, amount) => total + BigInt(amount), BigInt(0)).toString();
}

function getDayCellBackgroundClass(isCurrentMonth: boolean, isWeekendColumn: boolean) {
  if (isWeekendColumn) {
    return isCurrentMonth ? "bg-red-50/40" : "bg-red-50/25 text-slate-500 saturate-50";
  }

  return isCurrentMonth ? "bg-white" : "bg-slate-200/80 text-slate-500 saturate-50";
}

function getDailyAmountToneClass(dailyTotal: string, monthTotal: string, activeDateCount: number) {
  if (activeDateCount <= 0 || dailyTotal === "0" || monthTotal === "0") {
    return "text-slate-400";
  }

  const daily = BigInt(dailyTotal);
  const total = BigInt(monthTotal);
  const count = BigInt(activeDateCount);
  const indexedDaily = daily * count * BigInt(100);

  if (indexedDaily > total * BigInt(120)) {
    return "bg-red-50 text-red-600";
  }

  if (indexedDaily < total * BigInt(80)) {
    return "bg-emerald-50 text-emerald-600";
  }

  return "bg-amber-50 text-amber-600";
}
