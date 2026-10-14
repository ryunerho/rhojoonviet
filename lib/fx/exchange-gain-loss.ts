import { formatIntegerString } from "@/lib/fx/money";
import { getCurrencyFractionDigits, sanitizeCurrencyAmount } from "@/lib/fx/currency";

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
  currency = "VND",
): ExchangeGainLossResult {
  const digits = getCurrencyFractionDigits(currency);
  const sanitizedAmount = sanitizeCurrencyAmount(amountVnd, currency);
  const amountMinor = parseCurrencyMinor(sanitizedAmount, digits);
  const currentRate = parseRateHundredths(currentRatePerHundredVnd);
  const expectedRate = parseRateHundredths(expectedRatePerHundredVnd);

  if (
    amountMinor <= BigInt(0)
    || currentRate <= BigInt(0)
    || expectedRate <= BigInt(0)
  ) {
    return { type: "neutral", display: "0 KRW" };
  }

  const numerator = amountMinor * (currentRate - expectedRate);
  const denominator = (BigInt(10) ** BigInt(digits)) * BigInt(10000);
  const result = numerator >= BigInt(0)
    ? (numerator + denominator / BigInt(2)) / denominator
    : (numerator - denominator / BigInt(2)) / denominator;
  const absolute = result < BigInt(0) ? -result : result;
  const display = `${formatIntegerString(absolute.toString())} KRW`;

  if (result > BigInt(0)) {
    return { type: "gain", display };
  }

  if (result < BigInt(0)) {
    return { type: "loss", display };
  }

  return { type: "neutral", display: "0 KRW" };
}

function parseCurrencyMinor(value: string, digits: number) {
  if (!value || !/^\d+(\.\d*)?$/.test(value)) return BigInt(0);
  const [integer, fraction = ""] = value.split(".");
  return BigInt(integer || "0") * (BigInt(10) ** BigInt(digits))
    + BigInt(fraction.slice(0, digits).padEnd(digits, "0") || "0");
}

function parseRateHundredths(value: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return BigInt(0);
  const [integer, fraction = ""] = value.split(".");
  return BigInt(integer) * BigInt(100) + BigInt(fraction.padEnd(2, "0") || "0");
}
