import { formatCurrencyAmount, getCurrencyFractionDigits, type CurrencyCode } from "@/lib/fx/currency";

const AMOUNT_SCALE = BigInt(10000);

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
  const unit = AMOUNT_SCALE / BigInt(10) ** BigInt(digits);
  const divisor = BigInt(days) * unit;
  const rounded = (parseAmountScaled(total) * BigInt(2) + divisor) / (divisor * BigInt(2));
  const scaled = rounded * unit;
  const whole = scaled / AMOUNT_SCALE;
  const fraction = (scaled % AMOUNT_SCALE).toString().padStart(4, "0").slice(0, digits).replace(/0+$/, "");

  return fraction ? `${whole}.${fraction}` : whole.toString();
}

type CurrencyAmount = { amount: string; currency: CurrencyCode };

/**
 * 분석 총 소비 아래 줄. 표시 통화 일평균을 앞에, 다른 통화 일평균을 뒤에 전체 금액으로 둔다.
 * 예: "1,007,333 VND / 52,333 KRW". 일평균이 없으면(미래 달) 빈 문자열.
 */
export function formatAnalyticsAverageLine(primary: CurrencyAmount | null, secondary: CurrencyAmount | null) {
  if (!primary) return "";
  return [primary, secondary]
    .filter((item): item is CurrencyAmount => Boolean(item))
    .map(({ amount, currency }) => formatCurrencyAmount(amount, currency))
    .join(" / ");
}

function parseAmountScaled(value: string) {
  if (!/^\d+(\.\d{1,4})?$/.test(value)) return BigInt(0);
  const [integer, fraction = ""] = value.split(".");
  return BigInt(integer) * AMOUNT_SCALE + BigInt(fraction.padEnd(4, "0") || "0");
}
