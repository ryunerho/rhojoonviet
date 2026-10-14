import { formatIntegerString } from "@/lib/fx/money";

export function getRateDisplayUnitCount(rateToKrw: string | null | undefined): 1 | 100 {
  const rate = Number(rateToKrw);
  return Number.isFinite(rate) && rate > 0 && rate < 1 ? 100 : 1;
}

export function formatCurrencyToKrwRate(rateToKrw: string | null | undefined) {
  const rateText = rateToKrw?.trim();
  if (!rateText || !/^\d+(\.\d+)?$/.test(rateText)) return "";

  const rate = Number(rateText);
  if (!Number.isFinite(rate) || rate <= 0) return "";

  const [integerPart, fractionPart = ""] = rateText.split(".");
  const scale = BigInt(10) ** BigInt(fractionPart.length);
  const numerator = BigInt(`${integerPart}${fractionPart}`) * BigInt(getRateDisplayUnitCount(rateText));
  const whole = numerator / scale;
  const fractionalHundredths = (numerator % scale) * BigInt(100) / scale;
  return `${formatIntegerString(whole.toString())}.${fractionalHundredths.toString().padStart(2, "0")}`;
}

export function formatUsdToKrwRate(usdToKrw: string | null | undefined) {
  return formatCurrencyToKrwRate(usdToKrw);
}
