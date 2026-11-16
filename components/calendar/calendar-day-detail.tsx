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
  );
}
