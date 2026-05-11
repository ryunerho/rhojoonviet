import type { CurrencyCode } from "@/lib/fx/currency";
import { formatIntegerString } from "@/lib/fx/money";
import type { CalendarTransaction } from "@/types/calendar";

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

export function formatCalendarAmount(value: string, currency: CurrencyCode) {
  const amount = BigInt(normalizeIntegerString(value));

  if (amount === BigInt(0)) {
    return "";
  }

  if (currency === "VND") {
    if (amount >= BigInt(1000000)) {
      return `${formatCompactAmount(amount, BigInt(1000000))}M`;
    }

    if (amount >= BigInt(1000)) {
      return `${roundDivide(amount, BigInt(1000))}k`;
    }
  }

  if (amount >= BigInt(1000000)) {
    return `${formatCompactAmount(amount, BigInt(1000000))}M`;
  }

  return formatIntegerString(value);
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
