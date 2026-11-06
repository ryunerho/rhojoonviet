import { getCurrencyFractionDigits, type CurrencyCode } from "@/lib/fx/currency";
import { formatIntegerString } from "@/lib/fx/money";
import {
  getTransactionDisplayAmount,
  parseDisplayAmountScaled,
  sumDisplayCurrencyAmounts,
} from "@/lib/transactions/display-amount";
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

export function sumTransactions(
  transactions: CalendarTransaction[],
  currency: CurrencyCode,
  ratesToKrw: Record<string, string> = {},
) {
  return sumDisplayCurrencyAmounts(
    transactions.map((transaction) => getTransactionDisplayAmount(transaction, currency, ratesToKrw)),
  );
}

export function filterDailyColorBasisTransactions(transactions: CalendarTransaction[]) {
  return transactions.filter(
    (transaction) => !DAILY_COLOR_EXCLUDED_CATEGORIES.has(transaction.category),
  );
}

export function buildDailyColorAverageBasis(
  transactionsByDate: Record<string, CalendarTransaction[]>,
  currency: CurrencyCode,
  ratesToKrw: Record<string, string> = {},
) {
  const eligibleDailyTransactions = Object.values(transactionsByDate)
    .map(filterDailyColorBasisTransactions)
    .filter((dailyTransactions) => dailyTransactions.length > 0);
  const dailyTotals = eligibleDailyTransactions.map((dailyTransactions) => (
    sumColorBasisAmounts(dailyTransactions, currency, ratesToKrw)
  ));

  return {
    total: sumDisplayCurrencyAmounts(dailyTotals),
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

  const daily = parseDisplayAmountScaled(dailyTotal);
  const total = parseDisplayAmountScaled(colorBasisTotal);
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
  if (value.includes(".")) {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount === 0) return "";
    if (currency === "VND") return `${formatIntegerString(String(Math.round(amount / 1000)))}k`;
    const divisor = amount >= 1_000_000 ? 1_000_000 : amount >= 1_000 ? 1_000 : 1;
    const suffix = divisor === 1_000_000 ? "M" : divisor === 1_000 ? "k" : "";
    const maximumFractionDigits = amount >= 1_000 ? Math.min(1, getCurrencyFractionDigits(currency)) : getCurrencyFractionDigits(currency);
    return `${new Intl.NumberFormat("en-US", { maximumFractionDigits }).format(amount / divisor)}${suffix}`;
  }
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

  if (amount >= BigInt(1000)) return `${formatIntegerString(roundDivide(amount, BigInt(1000)).toString())}k`;

  return formatIntegerString(value);
}

export function sumStoredKrw(transactions: CalendarTransaction[]) {
  return transactions.reduce((total, transaction) => total + BigInt(normalizeIntegerString(transaction.amountKrw)), BigInt(0)).toString();
}

export function sumColorBasisAmounts(
  transactions: CalendarTransaction[],
  currency: CurrencyCode,
  ratesToKrw: Record<string, string> = {},
) {
  return sumDisplayCurrencyAmounts(
    transactions.map((transaction) => getColorBasisAmount(transaction, currency, ratesToKrw)),
  );
}

function getColorBasisAmount(
  transaction: CalendarTransaction,
  currency: CurrencyCode,
  ratesToKrw: Record<string, string>,
) {
  return getTransactionDisplayAmount(transaction, currency, ratesToKrw);
}

function normalizeIntegerString(value: string) {
  return /^\d+$/.test(value) ? value : "0";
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
