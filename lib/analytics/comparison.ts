import { addMonths } from "@/lib/calendar/date";
import { formatCalendarAmount } from "@/lib/calendar/transactions";
import { getCurrencyFractionDigits, type CurrencyCode } from "@/lib/fx/currency";
import { sumDisplayCurrencyAmounts, getTransactionDisplayAmount } from "@/lib/transactions/display-amount";
import type { CalendarTransaction } from "@/types/calendar";

const AMOUNT_SCALE = BigInt(10000);

export type AnalyticsComparisonPeriod = {
  /** 비교할 지난달(YYYY-MM). 미래 달이면 null. */
  previousMonth: string | null;
  /** 이번 달을 보고 있으면 오늘 날짜(일). 지난달도 1일~이 날까지만 비교한다. 지나간 달이면 null(달 전체). */
  cutoffDay: number | null;
  /** 일평균을 낼 날 수. 이번 달은 오늘까지, 지나간 달은 그 달 날 수, 미래 달은 0. */
  elapsedDays: number;
};

/**
 * 분석 월과 오늘 날짜로 비교 기준을 정한다.
 * 이번 달은 아직 끝나지 않았으므로 지난달 전체가 아니라 "지난달 같은 기간(1일~오늘 날짜)"과 비교한다.
 */
export function getAnalyticsComparisonPeriod(month: string, today: string): AnalyticsComparisonPeriod {
  const currentMonth = today.slice(0, 7);
  const [year, monthNumber] = month.split("-").map(Number);
  const daysInMonth = new Date(year, monthNumber, 0).getDate();

  if (month > currentMonth) {
    return { previousMonth: null, cutoffDay: null, elapsedDays: 0 };
  }

  if (month === currentMonth) {
    const day = Number(today.slice(8, 10));
    return { previousMonth: addMonths(month, -1), cutoffDay: day, elapsedDays: day };
  }

  return { previousMonth: addMonths(month, -1), cutoffDay: null, elapsedDays: daysInMonth };
}

/** 지난달 거래 중 비교 기간(1일~cutoffDay)에 들어가는 것만 표시 통화로 합한다. 화면 환산만 하며 저장값은 바꾸지 않는다. */
export function sumComparisonTotal(
  transactions: CalendarTransaction[],
  cutoffDay: number | null,
  currency: CurrencyCode,
  ratesToKrw: Record<string, string> = {},
) {
  const included = cutoffDay === null
    ? transactions
    : transactions.filter((transaction) => Number(transaction.spentDate.slice(8, 10)) <= cutoffDay);

  return sumDisplayCurrencyAmounts(
    included.map((transaction) => getTransactionDisplayAmount(transaction, currency, ratesToKrw)),
  );
}

/** 지난 기간 대비 증감률(%, 정수 반올림). 지난 기간이 0이면 비교할 수 없어 null. */
export function getChangePercent(current: string, previous: string) {
  const currentScaled = parseAmountScaled(current);
  const previousScaled = parseAmountScaled(previous);

  if (previousScaled === BigInt(0)) return null;

  const diff = currentScaled - previousScaled;
  const negative = diff < BigInt(0);
  const absolute = negative ? -diff : diff;
  // 반올림: (|차이| × 100 × 2 + 지난값) / (지난값 × 2)
  const rounded = (absolute * BigInt(200) + previousScaled) / (previousScaled * BigInt(2));
  const value = Number(rounded);

  return negative ? -value : value;
}

/** 합계를 날 수로 나눈 일평균. 통화 소수 자릿수에서 반올림한다. 날 수가 0이면 null. */
export function getDailyAverage(total: string, days: number, currency: CurrencyCode) {
  if (!Number.isInteger(days) || days <= 0) return null;

  const digits = Math.min(getCurrencyFractionDigits(currency), 4);
  const unit = AMOUNT_SCALE / BigInt(10) ** BigInt(digits);
  const divisor = BigInt(days) * unit;
  const rounded = (parseAmountScaled(total) * BigInt(2) + divisor) / (divisor * BigInt(2));
  const scaled = rounded * unit;
  const whole = scaled / AMOUNT_SCALE;
  const fraction = (scaled % AMOUNT_SCALE).toString().padStart(4, "0").slice(0, digits).replace(/0+$/, "");

  return fraction ? `${whole}.${fraction}` : whole.toString();
}

type CurrencyAmount = { amount: string; currency: CurrencyCode };

/** 달력 칸과 같은 축약 표기에 통화를 붙인다. 예: "3,722k VND", "193k KRW". 0은 "0 VND". */
export function formatCompactCurrencyAmount({ amount, currency }: CurrencyAmount) {
  return `${formatCalendarAmount(amount, currency) || "0"} ${currency}`;
}

/**
 * 분석 총 소비 아래 줄. 표시 통화 일평균을 앞에, 다른 통화 일평균을 뒤에 두고 증감률을 붙인다.
 * 예: "3,722k VND / 193k KRW · +1%". 일평균이 없으면(미래 달) 증감률만, 둘 다 없으면 빈 문자열.
 */
export function formatAnalyticsAverageLine(
  primary: CurrencyAmount | null,
  secondary: CurrencyAmount | null,
  changePercent: number | null,
) {
  const average = primary
    ? [primary, secondary].filter((item): item is CurrencyAmount => Boolean(item)).map(formatCompactCurrencyAmount).join(" / ")
    : "";
  const change = changePercent === null ? "" : `${changePercent > 0 ? "+" : ""}${changePercent}%`;

  return [average, change].filter(Boolean).join(" · ");
}

function parseAmountScaled(value: string) {
  if (!/^\d+(\.\d{1,4})?$/.test(value)) return BigInt(0);
  const [integer, fraction = ""] = value.split(".");
  return BigInt(integer) * AMOUNT_SCALE + BigInt(fraction.padEnd(4, "0") || "0");
}
