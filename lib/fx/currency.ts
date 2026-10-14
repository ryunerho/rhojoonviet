/** ISO 4217 code returned by the configured exchange-rate provider. */
export type CurrencyCode = string;

/** Kept for legacy VND/KRW controls and offline fallbacks. */
export const SUPPORTED_CURRENCIES: CurrencyCode[] = ["VND", "KRW"];

export function isCurrencyCode(value: unknown): value is CurrencyCode {
  return typeof value === "string" && /^[A-Z]{3}$/.test(value) && value !== "KPW";
}

export function getCurrencyFractionDigits(currency: CurrencyCode) {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}

export function formatCurrencyAmount(value: string, currency: CurrencyCode) {
  const fractionDigits = getCurrencyFractionDigits(currency);
  const normalized = value.trim().replace(/,/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return `0 ${currency}`;
  const negative = normalized.startsWith("-");
  const [integerPart, fractionPart = ""] = normalized.replace(/^-/, "").split(".");
  const integer = integerPart.replace(/^0+(?=\d)/, "");
  const fraction = fractionPart.slice(0, fractionDigits).replace(/0+$/, "");
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${negative ? "-" : ""}${grouped}${fraction ? `.${fraction}` : ""} ${currency}`;
}

export function sanitizeCurrencyAmount(value: string, currency: CurrencyCode) {
  const fractionDigits = getCurrencyFractionDigits(currency);
  const normalized = value.replace(/,/g, "").replace(/[^\d.]/g, "");
  const [integerPart = "", ...fractionParts] = normalized.split(".");
  const integer = integerPart.replace(/^0+(?=\d)/, "");
  const fraction = fractionParts.join("").slice(0, fractionDigits);
  return normalized.includes(".") && fractionDigits > 0
    ? `${integer || "0"}.${fraction}`
    : integer;
}
