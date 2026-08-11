import { formatIntegerString } from "@/lib/fx/money";

export function formatUsdToKrwRate(usdToKrw: string | null | undefined) {
  if (!usdToKrw) {
    return "";
  }

  const rate = Number(usdToKrw);

  if (!Number.isFinite(rate) || rate <= 0) {
    return "";
  }

  const [integerPart, fractionPart] = rate.toFixed(2).split(".");

  return `${formatIntegerString(integerPart)}.${fractionPart}`;
}
