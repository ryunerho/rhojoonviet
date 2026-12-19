import type { ReactNode } from "react";

import { getMonthlyAverageLine } from "@/lib/analytics/comparison";
import { getTodayDateValue } from "@/lib/calendar/date";
import { sumTransactions } from "@/lib/calendar/transactions";
import { formatCurrencyAmount, type CurrencyCode } from "@/lib/fx/currency";
import type { CalendarTransaction } from "@/types/calendar";

type MonthlySpendingSummaryProps = {
  month: string;
  transactions: CalendarTransaction[];
  currency: CurrencyCode;
  secondaryCurrency: CurrencyCode | null;
  ratesToKrw: Record<string, string>;
  total: string | null;
  showAverage: boolean;
  children: ReactNode;
};

export function MonthlySpendingSummary({
  month, transactions, currency, secondaryCurrency, ratesToKrw, total, showAverage, children,
}: MonthlySpendingSummaryProps) {
  const averageLine = showAverage
    ? getMonthlyAverageLine(transactions, month, getTodayDateValue(), currency, secondaryCurrency, ratesToKrw)
    : "";
  const secondaryTotal = total !== null && secondaryCurrency
    ? sumTransactions(transactions, secondaryCurrency, ratesToKrw)
    : null;

  return (
    <div data-month-summary>
      <div className="flex items-baseline justify-between gap-2 text-xs text-[var(--header-secondary)]">
        <p className="shrink-0">총 소비</p>
        {averageLine && (
          <p data-analytics-comparison className="text-right tabular-nums wrap-anywhere">
            {averageLine}
          </p>
        )}
      </div>
      <div className="mt-1 flex flex-wrap items-end justify-end gap-3">
        <div className="min-w-0 flex-auto wrap-anywhere">
          <p className="break-words text-2xl font-semibold tabular-nums">
            {total !== null ? formatCurrencyAmount(total, currency) : "—"}
          </p>
          {secondaryCurrency && secondaryTotal !== null && (
            <p data-month-secondary-total className="mt-1 text-xs tabular-nums text-[var(--header-secondary)]">
              {formatCurrencyAmount(secondaryTotal, secondaryCurrency)}
            </p>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}
