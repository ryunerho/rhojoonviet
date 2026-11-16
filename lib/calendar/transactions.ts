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
  const byDate: Record<string, CalendarTransaction[]> = {};

  for (const transaction of transactions) {
    (byDate[transaction.spentDate] ??= []).push(transaction);
  }

  return byDate;
}

/** 달력 한 칸에 필요한 합계: 그날 전체 합계와 색 기준 합계(주거·기타 제외), 건수. */
export type DailyTotals = { count: number; total: string; colorBasisTotal: string };

/** 날짜별 합계를 한 번에 계산한다. 달력 화면이 렌더마다 칸별로 다시 환산하지 않도록 useMemo로 묶어 쓴다. */
export function buildDailyTotals(
  transactionsByDate: Record<string, CalendarTransaction[]>,
  currency: CurrencyCode,
  ratesToKrw: Record<string, string> = {},
) {
  const totals: Record<string, DailyTotals> = {};

  for (const [date, dailyTransactions] of Object.entries(transactionsByDate)) {
    totals[date] = {
      count: dailyTransactions.length,
      total: sumTransactions(dailyTransactions, currency, ratesToKrw),
      colorBasisTotal: sumColorBasisAmounts(filterDailyColorBasisTransactions(dailyTransactions), currency, ratesToKrw),
    };
  }

  return totals;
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

export function sumColorBasisAmounts(
  transactions: CalendarTransaction[],
  currency: CurrencyCode,
  ratesToKrw: Record<string, string> = {},
) {
  return sumTransactions(transactions, currency, ratesToKrw);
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
