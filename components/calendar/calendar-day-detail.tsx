"use client";

import { formatFullAmount } from "@/components/calendar/calendar-format";
import type { useTransactionEdit } from "@/components/transactions/use-transaction-edit";
import { formatDateLabel } from "@/lib/calendar/date";
import type { CurrencyCode } from "@/lib/fx/currency";
import { getTransactionDisplayAmount } from "@/lib/transactions/display-amount";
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
  onQuickAdd: (date: string) => void;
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
  onQuickAdd,
}: CalendarDayDetailProps) {
  return (
    <section className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-3 text-[var(--foreground)]">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[var(--foreground)]">
            {selectedDate ? formatDateLabel(selectedDate) : "날짜 선택"}
          </p>
          {loading ? (
            <span className="mt-0.5 block text-xs text-[var(--text-muted)]">불러오는 중</span>
          ) : selectedTransactions.length > 0 && (
            <span data-selected-day-total className="mt-0.5 block text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
              {selectedTransactions.length}건 · {formatFullAmount(selectedTotal, currency)}
              {secondaryCurrency && selectedSecondaryTotal !== null && ` / ${formatFullAmount(selectedSecondaryTotal, secondaryCurrency)}`}
            </span>
          )}
        </div>
        {selectedDate && (
          <button
            type="button"
            data-day-detail-quick-add
            onClick={() => onQuickAdd(selectedDate)}
            aria-label={`${formatDateLabel(selectedDate)} 소비 입력`}
            className="inline-flex h-11 shrink-0 items-center justify-center rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)] transition hover:bg-[var(--accent-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
          >
            + 소비 입력
          </button>
        )}
      </div>

      {selectedTransactions.length === 0 ? (
        <div className="rounded-md bg-[var(--surface-subtle)] p-3 text-sm text-[var(--text-secondary)]">
          <p>{selectedDate ? "선택한 날짜의 거래 기록이 없습니다." : "달력에서 날짜를 선택해 주세요."}</p>
          {selectedDate && (
            <button
              type="button"
              data-day-detail-empty-quick-add
              onClick={() => onQuickAdd(selectedDate)}
              className="mt-3 inline-flex h-11 w-full items-center justify-center rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--accent-strong)] transition hover:bg-[var(--accent-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
            >
              + 소비 입력
            </button>
          )}
        </div>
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
              <p className="ml-3 shrink-0 text-sm font-semibold tabular-nums text-[var(--foreground)]">
                {formatFullAmount(getTransactionDisplayAmount(transaction, currency, ratesToKrw), currency)}
              </p>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
