"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import {
  filterTransactionsByCategory,
  getTransactionAmount,
  summarizeByCategory,
} from "@/lib/analytics/summary";
import { addMonths, getCurrentMonthValue, getMonthLabel } from "@/lib/calendar/date";
import type { CurrencyCode } from "@/lib/fx/currency";
import { convertKrwToVnd, convertVndToKrw, formatIntegerAmount, sanitizeIntegerInput } from "@/lib/fx/money";
import { preserveFormattedNumberCaret } from "@/lib/input/caret";
import type { AnalyticsResponse, CategorySummary } from "@/types/analytics";
import type { CalendarTransaction } from "@/types/calendar";
import { SPENDING_CATEGORIES, type SpendingCategory } from "@/types/transactions";

export function AnalyticsView() {
  const [month, setMonth] = useState(getCurrentMonthValue);
  const [currency, setCurrency] = useState<CurrencyCode>("VND");
  const [transactions, setTransactions] = useState<CalendarTransaction[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<SpendingCategory | null>(null);
  const [editingTransaction, setEditingTransaction] = useState<CalendarTransaction | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState("");
  const [supabaseConfigured, setSupabaseConfigured] = useState(true);

  useEffect(() => {
    let ignore = false;

    async function loadAnalytics() {
      const range = getAnalyticsMonthRange(month);

      setLoading(true);
      setMessage("");

      try {
        const response = await fetch(`/api/transactions/analytics?from=${range.from}&to=${range.to}`, {
          cache: "no-store",
        });
        const payload = (await response.json()) as AnalyticsResponse | { error?: string };

        if (!response.ok) {
          throw new Error("error" in payload ? payload.error : "분석 데이터를 불러오지 못했습니다.");
        }

        if (!ignore && "transactions" in payload) {
          setTransactions(payload.transactions);
          setSupabaseConfigured(payload.supabaseConfigured);
        }
      } catch (error) {
        if (!ignore) {
          setMessage(error instanceof Error ? error.message : "분석 데이터를 불러오지 못했습니다.");
          setTransactions([]);
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadAnalytics();

    return () => {
      ignore = true;
    };
  }, [month]);

  const summaries = useMemo(() => summarizeByCategory(transactions, currency), [transactions, currency]);
  const totalAmount = summaries.reduce((sum, summary) => sum + BigInt(summary.amount), BigInt(0)).toString();
  const effectiveSelectedCategory = selectedCategory && summaries.some((summary) => summary.category === selectedCategory)
    ? selectedCategory
    : summaries[0]?.category ?? null;
  const selectedTransactions = useMemo(
    () => filterTransactionsByCategory(transactions, effectiveSelectedCategory),
    [transactions, effectiveSelectedCategory],
  );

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
      setSelectedCategory(next.category);
      const nextMonth = next.spentDate.slice(0, 7);

      if (nextMonth !== month) {
        setMonth(nextMonth);
      } else {
        await reloadAnalytics(month, setTransactions, setSupabaseConfigured);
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
      await reloadAnalytics(month, setTransactions, setSupabaseConfigured);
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
        <div className="mb-4 flex items-center justify-between gap-3">
          <button
            type="button"
            aria-label="이전 월"
            onClick={() => setMonth((current) => addMonths(current, -1))}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-white/15"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <label className="min-w-0 flex-1 px-3 text-center">
            <input
              type="month"
              value={month}
              onChange={(event) => setMonth(event.target.value)}
              className="h-9 w-full max-w-40 min-w-0 rounded-md border border-white/30 bg-white/10 px-2 py-1 text-center text-[11px] font-semibold leading-none text-white outline-none"
            />
          </label>
          <button
            type="button"
            aria-label="다음 월"
            onClick={() => setMonth((current) => addMonths(current, 1))}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-white/15"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex items-end justify-between">
          <div>
            <p className="text-xs text-white/75">{getMonthLabel(month)} 총 소비</p>
            <p className="text-2xl font-semibold">{formatFullAmount(totalAmount, currency)}</p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <p className="text-right text-xs text-white/75">
              {transactions.length}건
              {loading ? " / 불러오는 중" : ""}
            </p>
            <CurrencyToggle currency={currency} onChange={setCurrency} />
          </div>
        </div>
      </header>

      {!supabaseConfigured && (
        <div className="rounded-md bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">
          Supabase 환경변수가 없어 빈 분석 화면을 표시합니다.
        </div>
      )}

      {message && (
        <div className="rounded-md bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700">
          {message}
        </div>
      )}

      <section className="rounded-md border border-[var(--border)] bg-white p-4">
        <PieChart summaries={summaries} />
      </section>

      <section className="overflow-hidden rounded-md border border-[var(--border)] bg-white">
        {summaries.length === 0 ? (
          <p className="p-4 text-sm text-slate-500">선택 기간의 소비 데이터가 없습니다.</p>
        ) : (
          summaries.map((summary) => (
            <button
              key={summary.category}
              type="button"
              onClick={() => setSelectedCategory(summary.category)}
              className={[
                "flex w-full items-center justify-between border-b border-slate-100 px-4 py-3 text-left last:border-b-0",
                effectiveSelectedCategory === summary.category ? "bg-slate-50" : "bg-white",
              ].join(" ")}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="rounded-md px-2 py-1 text-xs font-semibold text-white"
                  style={{ backgroundColor: summary.color }}
                >
                  {Math.round(summary.percent)}%
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">{summary.category}</p>
                  <p className="text-xs text-slate-500">{summary.count}건</p>
                </div>
              </div>
              <p className="ml-3 shrink-0 text-sm font-semibold text-slate-900">
                {formatFullAmount(summary.amount, currency)}
              </p>
            </button>
          ))
        )}
      </section>

      <section className="rounded-md border border-[var(--border)] bg-white p-3">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm font-semibold text-slate-900">
            {effectiveSelectedCategory ? `${effectiveSelectedCategory} 상세` : "카테고리 선택"}
          </p>
          <span className="text-xs text-slate-500">{selectedTransactions.length}건</span>
        </div>

        {selectedTransactions.length === 0 ? (
          <p className="rounded-md bg-slate-50 p-3 text-sm text-slate-500">
            표시할 상세 소비 내역이 없습니다.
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
                  <p className="text-sm font-semibold text-slate-900">{transaction.spentDate}</p>
                  <p className="truncate text-xs text-slate-500">{transaction.memo || "메모 없음"}</p>
                </div>
                <p className="ml-3 shrink-0 text-sm font-semibold text-slate-900">
                  {formatFullAmount(getTransactionAmount(transaction, currency), currency)}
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

function PieChart({ summaries }: { summaries: CategorySummary[] }) {
  const circumference = 238.761;
  const segments = summaries.reduce<Array<CategorySummary & { dash: number; offset: number }>>((acc, summary, index) => {
    const usedDash = acc.reduce((total, segment) => total + segment.dash, 0);
    const dash = index === summaries.length - 1
      ? Math.max(circumference - usedDash, 0)
      : (summary.percent / 100) * circumference;

    return [...acc, { ...summary, dash, offset: -usedDash }];
  }, []);
  const labels = summaries.reduce<Array<CategorySummary & { left: number; top: number; usedPercent: number }>>((acc, summary, index) => {
    const previousUsedPercent = acc.at(-1)?.usedPercent ?? 0;
    const nextUsedPercent = previousUsedPercent + summary.percent;
    const midPercent = previousUsedPercent + summary.percent / 2;
    const angle = (midPercent / 100) * Math.PI * 2 - Math.PI / 2;
    const radius = 40 + (index % 3) * 4 + (summary.percent < 8 ? 5 : 0);

    return [...acc, {
      ...summary,
      left: 50 + Math.cos(angle) * radius,
      top: 50 + Math.sin(angle) * radius,
      usedPercent: nextUsedPercent,
    }];
  }, []);

  if (summaries.length === 0) {
    return (
      <div className="mx-auto grid h-48 w-48 place-items-center rounded-full border-[24px] border-slate-100 text-sm font-semibold text-slate-400">
        데이터 없음
      </div>
    );
  }

  return (
    <div className="flex justify-center">
      <div className="relative h-52 w-52">
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
          {segments.map((summary) => (
            <circle
              key={summary.category}
              cx="60"
              cy="60"
              r="38"
              fill="transparent"
              stroke={summary.color}
              strokeWidth="28"
              strokeDasharray={`${summary.dash} ${circumference}`}
              strokeDashoffset={summary.offset}
            />
          ))}
        </svg>
        {labels.map((summary) => (
          <span
            key={summary.category}
            className="pointer-events-none absolute max-w-16 -translate-x-1/2 -translate-y-1/2 rounded bg-white/90 px-1 py-0.5 text-center text-[9px] font-semibold leading-3 shadow-sm"
            style={{
              border: `1px solid ${summary.color}`,
              color: summary.color,
              left: `${summary.left}%`,
              top: `${summary.top}%`,
            }}
          >
            {summary.category} {summary.percent.toFixed(1)}%
          </span>
        ))}
      </div>
    </div>
  );
}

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
            currency === option ? "bg-white text-[#d83d39]" : "text-white/80",
          ].join(" ")}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

async function reloadAnalytics(
  month: string,
  setTransactions: (transactions: CalendarTransaction[]) => void,
  setSupabaseConfigured: (configured: boolean) => void,
) {
  const range = getAnalyticsMonthRange(month);
  const response = await fetch(`/api/transactions/analytics?from=${range.from}&to=${range.to}`, {
    cache: "no-store",
  });
  const payload = (await response.json()) as AnalyticsResponse;

  if (response.ok) {
    setTransactions(payload.transactions);
    setSupabaseConfigured(payload.supabaseConfigured);
  }
}

function formatFullAmount(value: string, currency: CurrencyCode) {
  return `${formatIntegerAmount(value)} ${currency}`;
}

function getAnalyticsMonthRange(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const start = new Date(year, monthNumber - 1, 1);
  const end = new Date(year, monthNumber, 0);

  return {
    from: formatDateValue(start),
    to: formatDateValue(end),
  };
}

function formatDateValue(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");

  return `${year}-${month}-${day}`;
}
