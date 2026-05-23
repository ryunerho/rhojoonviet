"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { addMonths, buildCalendarDays, getCurrentMonthValue, getMonthLabel } from "@/lib/calendar/date";
import { groupTransactionsByDate, formatCalendarAmount, sumTransactions } from "@/lib/calendar/transactions";
import type { CurrencyCode } from "@/lib/fx/currency";
import { convertKrwToVnd, convertVndToKrw, formatIntegerAmount, sanitizeIntegerInput } from "@/lib/fx/money";
import { preserveFormattedNumberCaret } from "@/lib/input/caret";
import type { CalendarMonthResponse, CalendarTransaction } from "@/types/calendar";
import { SPENDING_CATEGORIES, type SpendingCategory } from "@/types/transactions";

const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
const COLOR_EXCLUDED_CATEGORY: SpendingCategory = "주거";

export function CalendarView() {
  const [month, setMonth] = useState(getCurrentMonthValue);
  const [currency, setCurrency] = useState<CurrencyCode>("VND");
  const [transactions, setTransactions] = useState<CalendarTransaction[]>([]);
  const [selectedDate, setSelectedDate] = useState<string | null>(getTodayDateValue);
  const [editingTransaction, setEditingTransaction] = useState<CalendarTransaction | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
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
      .map((dailyTransactions) => sumTransactions(filterColorBasisTransactions(dailyTransactions), currency))
      .filter((total) => total !== "0");

    return {
      monthTotal: sumAmountStrings(dailyTotals),
      activeDateCount: dailyTotals.length,
    };
  }, [byDate, currency]);

  async function handleSaveEdit(next: EditTransactionState) {
    if (!editingTransaction) {
      return;
    }

    setSaving(true);
    setMessage("");

    if (!next.activeCurrency) {
      setMessage("입력 금액을 확인해 주세요.");
      setSaving(false);
      return;
    }

    const amountVnd = sanitizeIntegerInput(next.amountVnd);
    const amountKrw = sanitizeIntegerInput(next.amountKrw);
    const inputAmount = next.activeCurrency === "VND" ? amountVnd : amountKrw;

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
          inputCurrency: next.activeCurrency,
          inputAmount,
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

  async function handleDeleteEdit() {
    if (!editingTransaction) {
      return;
    }

    const confirmed = window.confirm("정말 삭제하시겠습니까?");

    if (!confirmed) {
      return;
    }

    setDeleting(true);
    setMessage("");

    try {
      const response = await fetch(`/api/transactions/${editingTransaction.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? "삭제에 실패했습니다.");
      }

      setEditingTransaction(null);
      await reloadMonth(month, setTransactions, setSupabaseConfigured);
      setMessage("삭제 완료");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "삭제에 실패했습니다.");
    } finally {
      setDeleting(false);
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
            const colorBasisTotal = sumTransactions(filterColorBasisTransactions(dailyTransactions), currency);
            const isSelected = day.date === selectedDate;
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
                  day.isCurrentMonth ? "bg-white" : "bg-slate-200/80 text-slate-500 saturate-50",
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
          saving={saving}
          deleting={deleting}
          onClose={() => setEditingTransaction(null)}
          onSave={handleSaveEdit}
          onDelete={handleDeleteEdit}
        />
      )}
    </div>
  );
}

type EditTransactionState = {
  spentDate: string;
  category: SpendingCategory;
  amountVnd: string;
  amountKrw: string;
  activeCurrency: CurrencyCode | null;
  memo: string;
};

function EditTransactionSheet({
  transaction,
  saving,
  deleting,
  onClose,
  onSave,
  onDelete,
}: {
  transaction: CalendarTransaction;
  saving: boolean;
  deleting: boolean;
  onClose: () => void;
  onSave: (next: EditTransactionState) => void;
  onDelete: () => void;
}) {
  const [form, setForm] = useState<EditTransactionState>({
    spentDate: transaction.spentDate,
    category: transaction.category,
    amountVnd: transaction.amountVnd,
    amountKrw: transaction.amountKrw,
    activeCurrency: transaction.inputCurrency,
    memo: transaction.memo ?? "",
  });

  function handleVndChange(value: string) {
    const nextAmount = sanitizeIntegerInput(value);

    setForm((prev) => ({
      ...prev,
      amountVnd: nextAmount,
      amountKrw: nextAmount ? convertVndToKrw(nextAmount, transaction.vndToKrw) : "",
      activeCurrency: nextAmount ? "VND" : null,
    }));
  }

  function handleKrwChange(value: string) {
    const nextAmount = sanitizeIntegerInput(value);

    setForm((prev) => ({
      ...prev,
      amountVnd: nextAmount ? convertKrwToVnd(nextAmount, transaction.vndToKrw) : "",
      amountKrw: nextAmount,
      activeCurrency: nextAmount ? "KRW" : null,
    }));
  }

  return (
    <div className="absolute inset-0 z-40 flex items-end bg-slate-950/35">
      <div className="w-full rounded-t-2xl bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl">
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
          <label className="block w-full min-w-0">
            <span className="mb-1 block text-xs font-semibold text-slate-600">카테고리</span>
            <select
              value={form.category}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, category: event.target.value as SpendingCategory }))
              }
              className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[var(--accent)]"
            >
              {SPENDING_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>

          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-slate-600">금액</legend>
            <div className="grid grid-cols-2 gap-2">
              <label className="block w-full min-w-0">
                <span className="mb-1 block text-xs font-medium text-slate-500">VND</span>
                <input
                  inputMode="numeric"
                  value={formatIntegerAmount(form.amountVnd)}
                  disabled={form.activeCurrency === "KRW"}
                  onChange={(event) => {
                    preserveFormattedNumberCaret(event.currentTarget);
                    handleVndChange(event.currentTarget.value);
                  }}
                  className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold outline-none focus:border-[var(--accent)] disabled:bg-slate-100 disabled:text-slate-500"
                />
              </label>
              <label className="block w-full min-w-0">
                <span className="mb-1 block text-xs font-medium text-slate-500">KRW</span>
                <input
                  inputMode="numeric"
                  value={formatIntegerAmount(form.amountKrw)}
                  disabled={form.activeCurrency === "VND"}
                  onChange={(event) => {
                    preserveFormattedNumberCaret(event.currentTarget);
                    handleKrwChange(event.currentTarget.value);
                  }}
                  className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold outline-none focus:border-[var(--accent)] disabled:bg-slate-100 disabled:text-slate-500"
                />
              </label>
            </div>
          </fieldset>

          <label className="block w-full min-w-0">
            <span className="mb-1 block text-xs font-semibold text-slate-600">소비일자</span>
            <input
              type="date"
              value={form.spentDate}
              onChange={(event) => setForm((prev) => ({ ...prev, spentDate: event.target.value }))}
              className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[var(--accent)]"
            />
          </label>

          <label className="block w-full min-w-0">
            <span className="mb-1 block text-xs font-semibold text-slate-600">메모</span>
            <textarea
              rows={3}
              value={form.memo}
              onChange={(event) => setForm((prev) => ({ ...prev, memo: event.target.value }))}
              className="w-full min-w-0 resize-none appearance-none rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            />
          </label>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={saving || deleting || !form.activeCurrency || !form.amountVnd || !form.amountKrw || !form.spentDate}
            onClick={() => onSave(form)}
            className="h-11 w-full rounded-md bg-[var(--accent)] text-sm font-semibold text-white disabled:bg-slate-300 disabled:text-slate-500"
          >
            {saving ? "저장 중" : "수정 저장"}
          </button>
          <button
            type="button"
            disabled={saving || deleting}
            onClick={onDelete}
            className="h-11 w-full rounded-md bg-red-50 text-sm font-semibold text-red-600 disabled:bg-slate-100 disabled:text-slate-400"
          >
            {deleting ? "삭제 중" : "항목 삭제"}
          </button>
        </div>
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
