import type { CurrencyCode } from "@/lib/fx/currency";
import { convertKrwToCurrency } from "@/lib/fx/money";
import type { CalendarTransaction } from "@/types/calendar";

const AMOUNT_SCALE = BigInt(10000);

export function getTransactionDisplayAmount(
  transaction: CalendarTransaction,
  currency: CurrencyCode,
  ratesToKrw: Record<string, string> = {},
) {
  if (currency === "KRW") return transaction.amountKrw;
  if (transaction.inputCurrency === currency && transaction.inputAmount) return transaction.inputAmount;
  if (ratesToKrw[currency]) {
    return convertKrwToCurrency(transaction.amountKrw, currency, ratesToKrw[currency]) || "0";
  }
  return currency === "VND" ? transaction.amountVnd : "0";
}

export function sumDisplayCurrencyAmounts(values: string[]) {
  const total = values.reduce((sum, value) => sum + parseAmountScaled(value), BigInt(0));
  const whole = total / AMOUNT_SCALE;
  const fraction = (total % AMOUNT_SCALE).toString().padStart(4, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

function parseAmountScaled(value: string) {
  if (!/^\d+(\.\d{1,4})?$/.test(value)) return BigInt(0);
  const [integer, fraction = ""] = value.split(".");
  return BigInt(integer) * AMOUNT_SCALE + BigInt(fraction.padEnd(4, "0") || "0");
}
