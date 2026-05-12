"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { addMonths, buildCalendarDays, getCurrentMonthValue, getMonthLabel } from "@/lib/calendar/date";
import { groupTransactionsByDate, formatCalendarAmount, sumTransactions } from "@/lib/calendar/transactions";
import type { CurrencyCode } from "@/lib/fx/currency";
import { convertKrwToVnd, convertVndToKrw, formatIntegerAmount, sanitizeIntegerInput } from "@/lib/fx/money";
import type { CalendarMonthResponse, CalendarTransaction } from "@/types/calendar";
import { SPENDING_CATEGORIES, type SpendingCategory } from "@/types/transactions";

const weekdays = ["일", "월", "화", "수", "목", "금", "토"];

export function CalendarView() {
  const [month, setMonth] = useState(getCurrentMonthValue);
  const [currency, setCurrency] = useState<CurrencyCode>("KRW");
  const [transactions, setTransactions] = useState<CalendarTransaction[]>([]);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [editingTransaction, setEditingTransaction] = useState<CalendarTransaction | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [supabaseConfigured, setSupabaseConfigured] = useState(true);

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
      .map((dailyTransactions) => sumTransactions(dailyTransactions, currency))
      .filter((total) => total !== "0");

    return {
      monthTotal,
      activeDateCount: dailyTotals.length,
    };
  }, [byDate, currency, monthTotal]);

  async function handleSaveEdit(next: EditTransactionState) {
    if (!editingTransaction) {
      return;
    }

    setSaving(true);
    setMessage("");

    const amount = sanitizeIntegerInput(next.amount);
    const amountVnd = currency === "VND" ? amount : convertKrwToVnd(amount, editingTransaction.vndToKrw);
    const amountKrw = currency === "KRW" ? amount : convertVndToKrw(amount, editingTransaction.vndToKrw);

    try {
      const response = await fetch(`/api/transactions/${editingTransaction.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          spentDate: next.spentDate,
          category: next.category,
          amountVnd,
          amountKrw,
          inputCurrency: currency,
          inputAmount: amount,
          memo: next.memo.trim() || null,
        }),
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? "수정에 실패했습니다.");
      }

      setEditingTransaction(null);
      setSelectedDate(next.spentDate);
      const nextMonth = next.spentDate.slice(0, 7);

      if (nextMonth !== month) {
        setMonth(nextMonth);
      } else {
        await reloadMonth(month, setTransactions, setSupabaseConfigured);
      }

      setMessage("수정 완료");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "수정에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  }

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
        <div className="rounded-md bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">
          Supabase 환경변수가 없어 빈 달력을 표시합니다.
        </div>
      )}

      {message && (
        <div className="rounded-md bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700">
          {message}
        </div>
      )}

      <section className="overflow-hidden rounded-md border border-[var(--border)] bg-white">
        <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50 text-center text-[11px] font-semibold text-slate-500">
          {weekdays.map((day) => (
            <div key={day} className="py-2">
              {day}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((day) => {
            const dailyTransactions = byDate[day.date] ?? [];
            const dailyTotal = sumTransactions(dailyTransactions, currency);
            const isSelected = day.date === selectedDate;
            const amountToneClass = getDailyAmountToneClass(
              dailyTotal,
              dailyAverageBasis.monthTotal,
              dailyAverageBasis.activeDateCount,
            );

            return (
              <button
                key={day.date}
                type="button"
                onClick={() => setSelectedDate(day.date)}
                className={[
                  "flex min-h-16 flex-col items-start border-b border-r border-slate-100 p-1 text-left transition",
                  day.isCurrentMonth ? "bg-white" : "bg-slate-50 text-slate-300",
                  isSelected ? "ring-2 ring-inset ring-[var(--accent)]" : "",
                ].join(" ")}
              >
                <span
                  className={[
                    "inline-flex h-6 min-w-6 items-center justify-start rounded-md px-1 text-xs font-semibold",
                    day.isToday ? "bg-[var(--accent-soft)] text-[var(--accent-strong)]" : "text-slate-600",
                  ].join(" ")}
                >
                  {day.dayNumber}
                </span>
                {dailyTransactions.length > 0 && (
                  <div className="mt-1 w-full min-w-0 space-y-1">
                    <div className="flex max-w-full gap-1 overflow-hidden">
                      {dailyTransactions.slice(0, 4).map((transaction) => (
                        <span
                          key={transaction.id}
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--warning)]"
                        />
                      ))}
                    </div>
                    <p
                      className={[
                        "block w-full max-w-full truncate rounded px-0.5 text-[10px] font-semibold leading-4",
                        amountToneClass,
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
                onClick={() => setEditingTransaction(transaction)}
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

      {editingTransaction && (
        <EditTransactionSheet
          transaction={editingTransaction}
          currency={currency}
          saving={saving}
          onClose={() => setEditingTransaction(null)}
          onSave={handleSaveEdit}
        />
      )}
    </div>
  );
}

type EditTransactionState = {
  spentDate: string;
  category: SpendingCategory;
  amount: string;
  memo: string;
};

function EditTransactionSheet({
  transaction,
  currency,
  saving,
  onClose,
  onSave,
}: {
  transaction: CalendarTransaction;
  currency: CurrencyCode;
  saving: boolean;
  onClose: () => void;
  onSave: (next: EditTransactionState) => void;
}) {
  const [form, setForm] = useState<EditTransactionState>({
    spentDate: transaction.spentDate,
    category: transaction.category,
    amount: currency === "VND" ? transaction.amountVnd : transaction.amountKrw,
    memo: transaction.memo ?? "",
  });

  return (
    <div className="absolute inset-0 z-20 flex items-end bg-slate-950/35">
      <div className="safe-bottom w-full rounded-t-2xl bg-white p-4 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-[var(--accent-strong)]">소비 수정</p>
            <h2 className="text-xl font-semibold text-slate-950">{transaction.spentDate}</h2>
          </div>
          <button
            type="button"
            aria-label="닫기"
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-md bg-slate-100 text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-600">카테고리</span>
            <select
              value={form.category}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, category: event.target.value as SpendingCategory }))
              }
              className="h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[var(--accent)]"
            >
              {SPENDING_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-600">금액 ({currency})</span>
            <input
              inputMode="numeric"
              value={formatIntegerAmount(form.amount)}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, amount: sanitizeIntegerInput(event.target.value) }))
              }
              className="h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold outline-none focus:border-[var(--accent)]"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-600">소비일자</span>
            <input
              type="date"
              value={form.spentDate}
              onChange={(event) => setForm((prev) => ({ ...prev, spentDate: event.target.value }))}
              className="h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[var(--accent)]"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-600">메모</span>
            <textarea
              rows={3}
              value={form.memo}
              onChange={(event) => setForm((prev) => ({ ...prev, memo: event.target.value }))}
              className="w-full resize-none rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            />
          </label>
        </div>

        <button
          type="button"
          disabled={saving || !form.amount || !form.spentDate}
          onClick={() => onSave(form)}
          className="mt-4 h-11 w-full rounded-md bg-[var(--accent)] text-sm font-semibold text-white disabled:bg-slate-300 disabled:text-slate-500"
        >
          {saving ? "저장 중" : "수정 저장"}
        </button>
      </div>
    </div>
  );
}

function CurrencyToggle({
  currency,
  onChange,
}: {
  currency: CurrencyCode;
  onChange: (currency: CurrencyCode) => void;
}) {
  return (
    <div className="grid grid-cols-2 rounded-md bg-white/15 p-1 text-xs font-semibold">
      {(["VND", "KRW"] as const).map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          className={[
            "rounded px-2 py-1.5",
            currency === option ? "bg-white text-[var(--accent-strong)]" : "text-white/80",
          ].join(" ")}
        >
          {option}
        </button>
      ))}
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
