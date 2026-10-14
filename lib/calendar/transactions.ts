import { getCurrencyFractionDigits, type CurrencyCode } from "@/lib/fx/currency";
import { convertKrwToCurrency, formatIntegerString } from "@/lib/fx/money";
import type { CalendarTransaction } from "@/types/calendar";
import type { SpendingCategory } from "@/types/transactions";

export const DAILY_COLOR_EXCLUDED_CATEGORIES: ReadonlySet<SpendingCategory> = new Set([
  "주거",
  "기타",
]);

export type DailyAmountTone = "neutral" | "low" | "normal" | "high";
const AMOUNT_SCALE = BigInt(10000);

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
  const amountKrw = transactions.reduce((total, transaction) => total + BigInt(normalizeIntegerString(transaction.amountKrw)), BigInt(0)).toString();
  if (currency === "KRW") return amountKrw;
  const rate = ratesToKrw[currency];
  if (rate) return convertKrwToCurrency(amountKrw, currency, rate) || "0";
  if (currency === "VND") {
    return transactions.reduce((total, transaction) => total + BigInt(normalizeIntegerString(transaction.amountVnd)), BigInt(0)).toString();
  }
  return "0";
}

export function filterDailyColorBasisTransactions(transactions: CalendarTransaction[], currency?: CurrencyCode) {
  return transactions.filter(
    (transaction) => (!currency || transaction.inputCurrency === currency)
      && !DAILY_COLOR_EXCLUDED_CATEGORIES.has(transaction.category),
  );
}

export function buildDailyColorAverageBasis(
  transactionsByDate: Record<string, CalendarTransaction[]>,
  currency: CurrencyCode,
) {
  const eligibleDailyTransactions = Object.values(transactionsByDate)
    .map((day) => filterDailyColorBasisTransactions(day, currency))
    .filter((dailyTransactions) => dailyTransactions.length > 0);
  const dailyTotals = eligibleDailyTransactions.map((dailyTransactions) => (
    sumInputCurrencyAmounts(dailyTransactions, currency)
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

  const daily = parseAmountScaled(dailyTotal);
  const total = parseAmountScaled(colorBasisTotal);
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

export function sumInputCurrencyAmounts(transactions: CalendarTransaction[], currency: CurrencyCode) {
  const totalScaled = transactions.reduce((total, transaction) => {
    const value = transaction.inputCurrency === currency && transaction.inputAmount
      ? transaction.inputAmount
      : currency === "VND" ? transaction.amountVnd : currency === "KRW" ? transaction.amountKrw : "0";
    return total + parseAmountScaled(value);
  }, BigInt(0));
  const whole = totalScaled / AMOUNT_SCALE;
  const fraction = (totalScaled % AMOUNT_SCALE).toString().padStart(4, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

function parseAmountScaled(value: string) {
  if (!/^\d+(\.\d{1,4})?$/.test(value)) return BigInt(0);
  const [integer, fraction = ""] = value.split(".");
  return BigInt(integer) * AMOUNT_SCALE + BigInt(fraction.padEnd(4, "0") || "0");
}

function normalizeIntegerString(value: string) {
  return /^\d+$/.test(value) ? value : "0";
}

function sumAmountStrings(amounts: string[]) {
  const total = amounts.reduce((sum, amount) => sum + parseAmountScaled(amount), BigInt(0));
  const whole = total / AMOUNT_SCALE;
  const fraction = (total % AMOUNT_SCALE).toString().padStart(4, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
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
