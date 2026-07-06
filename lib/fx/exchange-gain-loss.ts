import { formatIntegerString, sanitizeIntegerInput } from "@/lib/fx/money";

export type ExchangeGainLossResult = {
  type: "gain" | "loss" | "neutral";
  display: string;
};

export function formatRatePerHundredVnd(vndToKrw: string | undefined) {
  if (!vndToKrw) {
    return "";
  }

  const rate = Number(vndToKrw);

  if (!Number.isFinite(rate) || rate <= 0) {
    return "";
  }

  return (rate * 100).toFixed(2);
}

export function formatExpectedRatePerHundredVnd(currentRatePerHundredVnd: string) {
  const rate = Number(currentRatePerHundredVnd);

  if (!Number.isFinite(rate) || rate <= 0) {
    return "";
  }

  return Math.max(0, rate - 0.02).toFixed(2);
}

export function sanitizeRatePerHundredInput(value: string) {
  const normalized = value.replace(/[^\d.]/g, "");

  if (!normalized) {
    return "";
  }

  const hasDecimalPoint = normalized.includes(".");
  const [integerPart = "", ...fractionParts] = normalized.split(".");
  const integer = integerPart.replace(/^0+(?=\d)/, "");
  const fraction = fractionParts.join("").slice(0, 2);

  if (hasDecimalPoint) {
    return `${integer || "0"}.${fraction}`;
  }

  return integer;
}

export function calculateExchangeGainLoss(
  amountVnd: string,
  currentRatePerHundredVnd: string,
  expectedRatePerHundredVnd: string,
): ExchangeGainLossResult {
  const amount = Number(sanitizeIntegerInput(amountVnd));
  const currentRate = Number(currentRatePerHundredVnd);
  const expectedRate = Number(expectedRatePerHundredVnd);

  if (
    !Number.isFinite(amount)
    || amount <= 0
    || !Number.isFinite(currentRate)
    || currentRate <= 0
    || !Number.isFinite(expectedRate)
    || expectedRate <= 0
  ) {
    return { type: "neutral", display: "0 KRW" };
  }

  const result = Math.round((amount * (currentRate - expectedRate)) / 100);
  const display = `${formatIntegerString(Math.abs(result))} KRW`;

  if (result > 0) {
    return { type: "gain", display };
  }

  if (result < 0) {
    return { type: "loss", display };
  }

  return { type: "neutral", display: "0 KRW" };
}
