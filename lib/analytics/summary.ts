import type { CurrencyCode } from "@/lib/fx/currency";
import type { CalendarTransaction } from "@/types/calendar";
import type { CategorySummary } from "@/types/analytics";
import { SPENDING_CATEGORIES, type SpendingCategory } from "@/types/transactions";

export const CATEGORY_COLORS: Record<SpendingCategory, string> = {
  식비: "#f85f5a",
  생활: "#ff9f4a",
  유흥: "#ffd34f",
  깨비: "#62c96b",
  주거: "#4fc9c1",
  기타: "#5b8def",
};

export function getTransactionAmount(transaction: CalendarTransaction, currency: CurrencyCode) {
  return currency === "VND" ? transaction.amountVnd : transaction.amountKrw;
}

export function summarizeByCategory(transactions: CalendarTransaction[], currency: CurrencyCode) {
  const totals = new Map<SpendingCategory, { amount: bigint; count: number }>();

  for (const category of SPENDING_CATEGORIES) {
    totals.set(category, { amount: BigInt(0), count: 0 });
  }

  for (const transaction of transactions) {
    const current = totals.get(transaction.category) ?? { amount: BigInt(0), count: 0 };
    totals.set(transaction.category, {
      amount: current.amount + parseIntegerAmount(getTransactionAmount(transaction, currency)),
      count: current.count + 1,
    });
  }

  const grandTotal = [...totals.values()].reduce((sum, current) => sum + current.amount, BigInt(0));

  return SPENDING_CATEGORIES.map((category): CategorySummary => {
    const total = totals.get(category) ?? { amount: BigInt(0), count: 0 };

    return {
      category,
      amount: total.amount.toString(),
      count: total.count,
      percent: grandTotal > BigInt(0) ? Number((total.amount * BigInt(10000)) / grandTotal) / 100 : 0,
      color: CATEGORY_COLORS[category],
    };
  })
    .filter((summary) => BigInt(summary.amount) > BigInt(0))
    .sort((left, right) => compareIntegerStrings(right.amount, left.amount));
}

export function filterTransactionsByCategory(transactions: CalendarTransaction[], category: SpendingCategory | null) {
  if (!category) {
    return [];
  }

  return transactions
    .filter((transaction) => transaction.category === category)
    .sort((left, right) => left.spentDate.localeCompare(right.spentDate));
}

function parseIntegerAmount(value: string) {
  return /^\d+$/.test(value) ? BigInt(value) : BigInt(0);
}

function compareIntegerStrings(left: string, right: string) {
  const leftAmount = parseIntegerAmount(left);
  const rightAmount = parseIntegerAmount(right);

  if (leftAmount > rightAmount) {
    return 1;
  }

  if (leftAmount < rightAmount) {
    return -1;
  }

  return 0;
}
