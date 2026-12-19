"use client";

import { formatFullAmount } from "@/components/calendar/calendar-format";
import { TransactionDetailAmount } from "@/components/transactions/transaction-detail-amount";
import type { useTransactionEdit } from "@/components/transactions/use-transaction-edit";
import { formatDateLabel } from "@/lib/calendar/date";
import type { CurrencyCode } from "@/lib/fx/currency";
import type { CalendarTransaction } from "@/types/calendar";

type CalendarDayDetailProps = {
  selectedDate: string | null;
  loading: boolean;
  selectedTransactions: CalendarTransaction[];
  selectedTotal: string;
  secondaryCurrency: CurrencyCode | null;
  selectedSecondaryTotal: string | null;
  currency: CurrencyCode;
  ratesToKrw: Record<string, string>;
  transactionEdit: ReturnType<typeof useTransactionEdit>;
};

export function CalendarDayDetail({
  selectedDate,
  loading,
  selectedTransactions,
  selectedTotal,
  secondaryCurrency,
  selectedSecondaryTotal,
  currency,
  ratesToKrw,
  transactionEdit,
}: CalendarDayDetailProps) {
  return (
    <section className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-3 text-[var(--foreground)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="text-sm font-semibold text-[var(--foreground)]">
          {selectedDate ? formatDateLabel(selectedDate) : "날짜 선택"}
        </p>
        {loading ? (
          <span className="text-xs text-[var(--text-muted)]">불러오는 중</span>
        ) : selectedTransactions.length > 0 && (
          <span data-selected-day-total className="text-balance text-xs font-semibold tabular-nums wrap-anywhere text-[var(--text-secondary)]">
            {selectedTransactions.length}건 · {formatFullAmount(selectedTotal, currency)}
            {secondaryCurrency && selectedSecondaryTotal !== null && ` / ${formatFullAmount(selectedSecondaryTotal, secondaryCurrency)}`}
          </span>
        )}
      </div>

      {selectedTransactions.length === 0 ? (
        <p className="rounded-md bg-[var(--surface-subtle)] p-3 text-sm text-[var(--text-secondary)]">
          {selectedDate ? "선택한 날짜의 거래 기록이 없습니다." : "달력에서 날짜를 선택해 주세요."}
        </p>
      ) : (
        <div className="space-y-2">
          {selectedTransactions.map((transaction) => (
            <button
              key={transaction.id}
              type="button"
              onClick={() => transactionEdit.openEdit(transaction)}
              className="flex min-h-11 w-full items-center justify-between rounded-md bg-[var(--surface-subtle)] px-3 py-3 text-left transition hover:bg-[var(--accent-soft)]/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--foreground)]">{transaction.category}</p>
                <p className="truncate text-xs text-[var(--text-muted)]">{transaction.memo || "메모 없음"}</p>
              </div>
              <TransactionDetailAmount
                transaction={transaction}
                currency={currency}
                secondaryCurrency={secondaryCurrency}
                ratesToKrw={ratesToKrw}
              />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
