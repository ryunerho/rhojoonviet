import type { CurrencyCode } from "@/lib/fx/currency";
import { formatIntegerString } from "@/lib/fx/money";
import type { CalendarTransaction } from "@/types/calendar";
import type { SpendingCategory } from "@/types/transactions";

export const DAILY_COLOR_EXCLUDED_CATEGORIES: ReadonlySet<SpendingCategory> = new Set([
  "주거",
  "기타",
]);

export type DailyAmountTone = "neutral" | "low" | "normal" | "high";

export function groupTransactionsByDate(transactions: CalendarTransaction[]) {
  return transactions.reduce<Record<string, CalendarTransaction[]>>((acc, transaction) => {
    acc[transaction.spentDate] = [...(acc[transaction.spentDate] ?? []), transaction];
    return acc;
  }, {});
}

export function sumTransactions(transactions: CalendarTransaction[], currency: CurrencyCode) {
  return transactions.reduce((total, transaction) => {
    const amount = currency === "VND" ? transaction.amountVnd : transaction.amountKrw;
    return total + BigInt(normalizeIntegerString(amount));
  }, BigInt(0)).toString();
}

export function filterDailyColorBasisTransactions(transactions: CalendarTransaction[]) {
  return transactions.filter(
    (transaction) => !DAILY_COLOR_EXCLUDED_CATEGORIES.has(transaction.category),
  );
}

export function buildDailyColorAverageBasis(
  transactionsByDate: Record<string, CalendarTransaction[]>,
  currency: CurrencyCode,
) {
  const eligibleDailyTransactions = Object.values(transactionsByDate)
    .map(filterDailyColorBasisTransactions)
    .filter((dailyTransactions) => dailyTransactions.length > 0);
  const dailyTotals = eligibleDailyTransactions.map((dailyTransactions) => (
    sumTransactions(dailyTransactions, currency)
  ));

  return {
    total: sumAmountStrings(dailyTotals),
    dateCount: eligibleDailyTransactions.length,
  };
}

export function getDailyAmountTone(
  dailyTotal: string,
  colorBasisTotal: string,
  spendingDateCount: number,
): DailyAmountTone {
  if (spendingDateCount <= 0 || dailyTotal === "0" || colorBasisTotal === "0") {
    return "neutral";
  }

  const daily = BigInt(dailyTotal);
  const total = BigInt(colorBasisTotal);
  const count = BigInt(spendingDateCount);
  const indexedDaily = daily * count * BigInt(100);

  if (indexedDaily > total * BigInt(120)) {
    return "high";
  }

  if (indexedDaily < total * BigInt(80)) {
    return "low";
  }

  return "normal";
}

export function formatCalendarAmount(value: string, currency: CurrencyCode) {
  const amount = BigInt(normalizeIntegerString(value));

  if (amount === BigInt(0)) {
    return "";
  }

  if (currency === "VND") {
    return `${formatIntegerString(roundDivide(amount, BigInt(1000)).toString())}k`;
  }

  if (amount >= BigInt(1000000)) {
    return `${formatCompactAmount(amount, BigInt(1000000))}M`;
  }

  return formatIntegerString(value);
}

function normalizeIntegerString(value: string) {
  return /^\d+$/.test(value) ? value : "0";
}

function sumAmountStrings(amounts: string[]) {
  return amounts.reduce((total, amount) => total + BigInt(amount), BigInt(0)).toString();
}

function formatCompactAmount(value: bigint, divisor: bigint) {
  const tenths = roundDivide(value * BigInt(10), divisor);
  const integerPart = tenths / BigInt(10);
  const fractionPart = tenths % BigInt(10);

  return fractionPart === BigInt(0) ? integerPart.toString() : `${integerPart}.${fractionPart}`;
}

function roundDivide(numerator: bigint, denominator: bigint) {
  return (numerator + denominator / BigInt(2)) / denominator;
}
