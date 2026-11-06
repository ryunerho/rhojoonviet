import type { CurrencyCode } from "@/lib/fx/currency";
import { convertKrwToCurrency } from "@/lib/fx/money";
import type { CalendarTransaction } from "@/types/calendar";

// 화면 표시 금액 module (Task 91).
// 달력·분석이 합계·비교·일평균을 낼 때 금액 문자열을 소수 4자리 정수(BigInt)로 바꿔 계산한다.
// 통화 소수 자릿수는 ISO 기준 최대 4자리라 이 단위로 정확히 더할 수 있다.

/** 표시 금액 1 = 10000 단위. */
export const DISPLAY_AMOUNT_SCALE = BigInt(10000);
const DISPLAY_AMOUNT_FRACTION_DIGITS = 4;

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

/** "1234.5" → 12345000n. 음수·소수 5자리 이상·숫자가 아닌 값은 0으로 본다(합계에서 빠진다). */
export function parseDisplayAmountScaled(value: string) {
  if (!/^\d+(\.\d{1,4})?$/.test(value)) return BigInt(0);
  const [integer, fraction = ""] = value.split(".");
  return BigInt(integer) * DISPLAY_AMOUNT_SCALE + BigInt(fraction.padEnd(DISPLAY_AMOUNT_FRACTION_DIGITS, "0") || "0");
}

/** 12345000n → "1234.5". 끝자리 0은 지운다. */
export function formatDisplayAmountScaled(value: bigint) {
  const whole = value / DISPLAY_AMOUNT_SCALE;
  const fraction = (value % DISPLAY_AMOUNT_SCALE).toString().padStart(DISPLAY_AMOUNT_FRACTION_DIGITS, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

export function sumDisplayCurrencyAmounts(values: string[]) {
  return formatDisplayAmountScaled(values.reduce((sum, value) => sum + parseDisplayAmountScaled(value), BigInt(0)));
}

/** 정렬용 비교. left가 크면 1, 작으면 -1, 같으면 0. */
export function compareDisplayAmounts(left: string, right: string) {
  const leftAmount = parseDisplayAmountScaled(left);
  const rightAmount = parseDisplayAmountScaled(right);
  if (leftAmount > rightAmount) return 1;
  if (leftAmount < rightAmount) return -1;
  return 0;
}
