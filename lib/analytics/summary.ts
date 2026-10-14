import type { CurrencyCode } from "@/lib/fx/currency";
import { convertKrwToCurrency } from "@/lib/fx/money";
import type { CalendarTransaction } from "@/types/calendar";
import type { CategorySummary } from "@/types/analytics";
import { SPENDING_CATEGORIES, type SpendingCategory } from "@/types/transactions";

const AMOUNT_SCALE = BigInt(10000);

export const CATEGORY_COLORS: Record<SpendingCategory, string> = {
  식비: "#f85f5a",
  생활: "#ff9f4a",
  유흥: "#ffd34f",
  깨비: "#62c96b",
  주거: "#4fc9c1",
  기타: "#5b8def",
};

export function getTransactionAmount(
  transaction: CalendarTransaction,
  currency: CurrencyCode,
  ratesToKrw: Record<string, string> = {},
) {
  if (transaction.inputCurrency === currency && transaction.inputAmount) return transaction.inputAmount;
  if (currency === "VND") return transaction.amountVnd;
  if (currency === "KRW") return transaction.amountKrw;
  return ratesToKrw[currency]
    ? convertKrwToCurrency(transaction.amountKrw, currency, ratesToKrw[currency])
    : "0";
}

export function summarizeByCategory(transactions: CalendarTransaction[], currency: CurrencyCode) {
  const totals = new Map<SpendingCategory, { amount: bigint; count: number }>();

  for (const category of SPENDING_CATEGORIES) {
    totals.set(category, { amount: BigInt(0), count: 0 });
  }

  for (const transaction of transactions) {
    const current = totals.get(transaction.category) ?? { amount: BigInt(0), count: 0 };
    totals.set(transaction.category, {
      amount: current.amount + parseAmountScaled(getTransactionAmount(transaction, currency)),
      count: current.count + 1,
    });
  }

  const grandTotal = [...totals.values()].reduce((sum, current) => sum + current.amount, BigInt(0));

  return SPENDING_CATEGORIES.map((category): CategorySummary => {
    const total = totals.get(category) ?? { amount: BigInt(0), count: 0 };

    return {
      category,
      amount: formatAmountScaled(total.amount),
      count: total.count,
      percent: grandTotal > BigInt(0) ? Number((total.amount * BigInt(10000)) / grandTotal) / 100 : 0,
      color: CATEGORY_COLORS[category],
    };
  })
    .filter((summary) => parseAmountScaled(summary.amount) > BigInt(0))
    .sort((left, right) => compareIntegerStrings(right.amount, left.amount));
}

export function getDominantCurrency(transactions: CalendarTransaction[], selectedCurrency: CurrencyCode) {
  const totals = new Map<CurrencyCode, bigint>();
  for (const transaction of transactions) {
    totals.set(transaction.inputCurrency, (totals.get(transaction.inputCurrency) ?? BigInt(0))
      + parseIntegerAmount(transaction.amountKrw));
  }
  return [...totals.entries()].sort(([leftCode, leftAmount], [rightCode, rightAmount]) => {
    if (leftAmount !== rightAmount) return leftAmount > rightAmount ? -1 : 1;
    if (leftCode === selectedCurrency) return -1;
    if (rightCode === selectedCurrency) return 1;
    return leftCode.localeCompare(rightCode);
  })[0]?.[0] ?? selectedCurrency;
}

export function sumCurrencyAmounts(values: string[]) {
  return formatAmountScaled(values.reduce((sum, value) => sum + parseAmountScaled(value), BigInt(0)));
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

function parseAmountScaled(value: string) {
  if (!/^\d+(\.\d{1,4})?$/.test(value)) return BigInt(0);
  const [integer, fraction = ""] = value.split(".");
  return BigInt(integer) * AMOUNT_SCALE + BigInt(fraction.padEnd(4, "0") || "0");
}

function formatAmountScaled(value: bigint) {
  const whole = value / AMOUNT_SCALE;
  const fraction = (value % AMOUNT_SCALE).toString().padStart(4, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

function parseAmountScaledFromFormatted(value: string) {
  return parseAmountScaled(value);
}

function compareIntegerStrings(left: string, right: string) {
  const leftAmount = parseAmountScaledFromFormatted(left);
  const rightAmount = parseAmountScaledFromFormatted(right);

  if (leftAmount > rightAmount) {
    return 1;
  }

  if (leftAmount < rightAmount) {
    return -1;
  }

  return 0;
}
