import { sumTransactions } from "@/lib/calendar/transactions";
import { formatCurrencyAmount, getCurrencyFractionDigits, type CurrencyCode } from "@/lib/fx/currency";
import {
  DISPLAY_AMOUNT_SCALE,
  formatDisplayAmountScaled,
  parseDisplayAmountScaled,
} from "@/lib/transactions/display-amount";
import type { CalendarTransaction } from "@/types/calendar";

/**
 * 일평균을 낼 날 수. 이번 달은 아직 끝나지 않았으므로 오늘 날짜(일)까지,
 * 지나간 달은 그 달 날 수, 미래 달은 0(일평균 없음).
 */
export function getAnalyticsElapsedDays(month: string, today: string) {
  const currentMonth = today.slice(0, 7);
  if (month > currentMonth) return 0;
  if (month === currentMonth) return Number(today.slice(8, 10));

  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(year, monthNumber, 0).getDate();
}

/** 합계를 날 수로 나눈 일평균. 통화 소수 자릿수에서 반올림한다. 날 수가 0이면 null. */
export function getDailyAverage(total: string, days: number, currency: CurrencyCode) {
  if (!Number.isInteger(days) || days <= 0) return null;

  const digits = Math.min(getCurrencyFractionDigits(currency), 4);
  const unit = DISPLAY_AMOUNT_SCALE / BigInt(10) ** BigInt(digits);
  const divisor = BigInt(days) * unit;
  // 반올림한 값은 unit의 배수라 통화 자릿수보다 긴 소수가 생기지 않는다.
  const rounded = (parseDisplayAmountScaled(total) * BigInt(2) + divisor) / (divisor * BigInt(2));

  return formatDisplayAmountScaled(rounded * unit);
}

type CurrencyAmount = { amount: string; currency: CurrencyCode };

/**
 * 총 소비 오른쪽에 표시 통화 일평균을 앞에, 다른 통화 일평균을 뒤에 둔다.
 * 예: "1,007,333 VND / 52,333 KRW". 일평균이 없으면(미래 달) 빈 문자열.
 */
export function formatAnalyticsAverageLine(primary: CurrencyAmount | null, secondary: CurrencyAmount | null) {
  if (!primary) return "";
  return [primary, secondary]
    .filter((item): item is CurrencyAmount => Boolean(item))
    .map(({ amount, currency }) => formatCurrencyAmount(amount, currency))
    .join(" / ");
}

/** 달력과 분석의 일평균은 주거비만 제외한다. 달력 날짜 색상과 달리 기타 지출도 포함한다. */
export function getMonthlyAverageLine(
  transactions: CalendarTransaction[],
  month: string,
  today: string,
  currency: CurrencyCode,
  secondaryCurrency: CurrencyCode | null,
  ratesToKrw: Record<string, string>,
) {
  const days = getAnalyticsElapsedDays(month, today);
  if (!days) return "";

  const spending = transactions.filter((transaction) => transaction.category !== "주거");
  function average(unit: CurrencyCode) {
    const amount = getDailyAverage(sumTransactions(spending, unit, ratesToKrw), days, unit);
    return amount === null ? null : { amount, currency: unit };
  }

  return formatAnalyticsAverageLine(average(currency), secondaryCurrency ? average(secondaryCurrency) : null);
}
