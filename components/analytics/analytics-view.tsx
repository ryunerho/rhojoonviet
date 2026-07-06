"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { TransactionEditSheet } from "@/components/transactions/transaction-edit-sheet";
import { useTransactionEdit } from "@/components/transactions/use-transaction-edit";
import { CurrencyToggle } from "@/components/ui/currency-toggle";
import { StatusMessage } from "@/components/ui/status-message";
import {
  filterTransactionsByCategory,
  getTransactionAmount,
  summarizeByCategory,
} from "@/lib/analytics/summary";
import { addMonths, getCurrentMonthValue, getMonthLabel } from "@/lib/calendar/date";
import type { CurrencyCode } from "@/lib/fx/currency";
import { formatIntegerAmount } from "@/lib/fx/money";
import type { AnalyticsResponse, CategorySummary } from "@/types/analytics";
import type { CalendarTransaction } from "@/types/calendar";
import type { SpendingCategory } from "@/types/transactions";

export function AnalyticsView() {
  const [month, setMonth] = useState(getCurrentMonthValue);
  const [currency, setCurrency] = useState<CurrencyCode>("VND");
  const [transactions, setTransactions] = useState<CalendarTransaction[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<SpendingCategory | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [supabaseConfigured, setSupabaseConfigured] = useState(true);
  const transactionEdit = useTransactionEdit({
    onMessage: setMessage,
    onSaved: async ({ next }) => {
      setSelectedCategory(next.category);
      const nextMonth = next.spentDate.slice(0, 7);

      if (nextMonth !== month) {
        setMonth(nextMonth);
      } else {
        await reloadAnalytics(month, setTransactions, setSupabaseConfigured);
      }

      setMessage("수정 완료");
    },
    onDeleted: async () => {
      await reloadAnalytics(month, setTransactions, setSupabaseConfigured);
      setMessage("삭제 완료");
    },
  });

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
            <CurrencyToggle
              currency={currency}
              activeClassName="bg-white text-[#d83d39]"
              onChange={setCurrency}
            />
          </div>
        </div>
      </header>

      {!supabaseConfigured && (
        <StatusMessage tone="info" size="xs">
          Supabase 환경변수가 없어 빈 분석 화면을 표시합니다.
        </StatusMessage>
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
                onClick={() => transactionEdit.openEdit(transaction)}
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
