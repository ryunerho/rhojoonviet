const RATE_SCALE = BigInt(100000000);

export function sanitizeIntegerInput(value: string) {
  return value.replace(/[^\d]/g, "").replace(/^0+(?=\d)/, "");
}

export function formatIntegerAmount(value: string) {
  const sanitized = sanitizeIntegerInput(value);

  if (!sanitized) {
    return "";
  }

  return formatIntegerString(sanitized);
}

export function formatIntegerString(value: string | number) {
  const normalized = String(value).trim().replace(/,/g, "");

  if (!/^-?\d+$/.test(normalized)) {
    return "0";
  }

  const sign = normalized.startsWith("-") ? "-" : "";
  const digits = normalized.replace(/^-/, "").replace(/^0+(?=\d)/, "");

  return `${sign}${digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
}

export function convertVndToKrw(amountVnd: string, vndToKrw: string) {
  return convertForeignToKrw(amountVnd, vndToKrw);
}

export function convertKrwToVnd(amountKrw: string, vndToKrw: string) {
  return convertKrwToForeign(amountKrw, vndToKrw);
}

export function convertUsdToKrw(amountUsd: string, usdToKrw: string) {
  return convertForeignToKrw(amountUsd, usdToKrw);
}

export function convertKrwToUsd(amountKrw: string, usdToKrw: string) {
  return convertKrwToForeign(amountKrw, usdToKrw);
}

function convertForeignToKrw(amount: string, foreignToKrw: string) {
  const sanitizedAmount = sanitizeIntegerInput(amount);

  if (!sanitizedAmount) {
    return "";
  }

  const scaledRate = parseRateToScaledInteger(foreignToKrw);

  return roundDivide(BigInt(sanitizedAmount) * scaledRate, RATE_SCALE).toString();
}

function convertKrwToForeign(amount: string, foreignToKrw: string) {
  const sanitizedAmount = sanitizeIntegerInput(amount);

  if (!sanitizedAmount) {
    return "";
  }

  const scaledRate = parseRateToScaledInteger(foreignToKrw);

  return roundDivide(BigInt(sanitizedAmount) * RATE_SCALE, scaledRate).toString();
}

function parseRateToScaledInteger(rate: string) {
  const [integerPart, fractionPart = ""] = rate.trim().split(".");
  const normalizedInteger = integerPart.replace(/[^\d]/g, "") || "0";
  const normalizedFraction = fractionPart.replace(/[^\d]/g, "").slice(0, 8).padEnd(8, "0");
  const scaled = BigInt(`${normalizedInteger}${normalizedFraction}`);

  if (scaled <= BigInt(0)) {
    throw new Error("유효하지 않은 환율입니다.");
  }

  return scaled;
}

function roundDivide(numerator: bigint, denominator: bigint) {
  return (numerator + denominator / BigInt(2)) / denominator;
}
