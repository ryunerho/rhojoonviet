import { formatCurrencyAmount, type CurrencyCode } from "@/lib/fx/currency";
import { getTransactionDisplayAmount } from "@/lib/transactions/display-amount";
import type { CalendarTransaction } from "@/types/calendar";

type TransactionDetailAmountProps = {
  transaction: CalendarTransaction;
  currency: CurrencyCode;
  secondaryCurrency: CurrencyCode | null;
  ratesToKrw: Record<string, string>;
};

export function TransactionDetailAmount({
  transaction,
  currency,
  secondaryCurrency,
  ratesToKrw,
}: TransactionDetailAmountProps) {
  function formatAmount(code: CurrencyCode) {
    return formatCurrencyAmount(getTransactionDisplayAmount(transaction, code, ratesToKrw), code);
  }

  return (
    <p className="ml-3 max-w-2/3 shrink-0 text-right tabular-nums wrap-anywhere">
      <span className="block text-sm font-semibold text-[var(--foreground)]">{formatAmount(currency)}</span>
      {secondaryCurrency && (
        <span className="block text-xs text-[var(--text-muted)]">{formatAmount(secondaryCurrency)}</span>
      )}
    </p>
  );
}
