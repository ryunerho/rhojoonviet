const RATE_SCALE = BigInt(100000000);
const USD_AMOUNT_SCALE = BigInt(10);

export type LinkedExchangeInputCurrency = "VND" | "KRW" | "USD";

export type LinkedExchangeAmounts = {
  amountVnd: string;
  amountKrw: string;
  amountUsd: string;
};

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

export function sanitizeUsdInput(value: string) {
  const normalized = value.replace(/,/g, "").replace(/[^\d.]/g, "");

  if (!normalized) {
    return "";
  }

  const hasDecimalPoint = normalized.includes(".");
  const [integerPart = "", ...fractionParts] = normalized.split(".");
  const integer = integerPart.replace(/^0+(?=\d)/, "") || "0";
  const fraction = fractionParts.join("").slice(0, 1);

  return hasDecimalPoint ? `${integer}.${fraction}` : integer;
}

export function formatUsdAmount(value: string) {
  const sanitized = sanitizeUsdInput(value);

  if (!sanitized) {
    return "";
  }

  const [integer, fraction] = sanitized.split(".");
  const formattedInteger = formatIntegerString(integer);

  return sanitized.includes(".") ? `${formattedInteger}.${fraction ?? ""}` : formattedInteger;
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
  return convertIntegerForeignToKrw(amountVnd, vndToKrw);
}

export function convertKrwToVnd(amountKrw: string, vndToKrw: string) {
  return convertKrwToIntegerForeign(amountKrw, vndToKrw);
}

export function convertUsdToKrw(amountUsd: string, usdToKrw: string) {
  const amountCents = parseUsdToCents(amountUsd);

  if (amountCents === null) {
    return "";
  }

  const scaledRate = parseRateToScaledInteger(usdToKrw);

  return roundDivide(amountCents * scaledRate, RATE_SCALE * USD_AMOUNT_SCALE).toString();
}

export function convertKrwToUsd(amountKrw: string, usdToKrw: string) {
  const sanitizedAmount = sanitizeIntegerInput(amountKrw);

  if (!sanitizedAmount) {
    return "";
  }

  const scaledRate = parseRateToScaledInteger(usdToKrw);
  const amountCents = roundDivide(
    BigInt(sanitizedAmount) * RATE_SCALE * USD_AMOUNT_SCALE,
    scaledRate,
  );

  return formatUsdCents(amountCents);
}

export function calculateLinkedExchangeAmounts(
  inputCurrency: LinkedExchangeInputCurrency,
  inputAmount: string,
  vndToKrw: string,
  usdToKrw: string | null,
): LinkedExchangeAmounts {
  if (inputCurrency === "VND") {
    const amountKrw = convertVndToKrw(inputAmount, vndToKrw);

    return {
      amountVnd: inputAmount,
      amountKrw,
      amountUsd: amountKrw && usdToKrw ? convertKrwToUsd(amountKrw, usdToKrw) : "",
    };
  }

  if (inputCurrency === "USD") {
    const amountKrw = usdToKrw ? convertUsdToKrw(inputAmount, usdToKrw) : "";

    return {
      amountVnd: amountKrw ? convertKrwToVnd(amountKrw, vndToKrw) : "",
      amountKrw,
      amountUsd: inputAmount,
    };
  }

  return {
    amountVnd: convertKrwToVnd(inputAmount, vndToKrw),
    amountKrw: inputAmount,
    amountUsd: usdToKrw ? convertKrwToUsd(inputAmount, usdToKrw) : "",
  };
}

function convertIntegerForeignToKrw(amount: string, foreignToKrw: string) {
  const sanitizedAmount = sanitizeIntegerInput(amount);

  if (!sanitizedAmount) {
    return "";
  }

  const scaledRate = parseRateToScaledInteger(foreignToKrw);

  return roundDivide(BigInt(sanitizedAmount) * scaledRate, RATE_SCALE).toString();
}

function convertKrwToIntegerForeign(amount: string, foreignToKrw: string) {
  const sanitizedAmount = sanitizeIntegerInput(amount);

  if (!sanitizedAmount) {
    return "";
  }

  const scaledRate = parseRateToScaledInteger(foreignToKrw);

  return roundDivide(BigInt(sanitizedAmount) * RATE_SCALE, scaledRate).toString();
}

function parseUsdToCents(value: string) {
  const sanitized = sanitizeUsdInput(value);

  if (!sanitized) {
    return null;
  }

  const [integerPart, fractionPart = ""] = sanitized.split(".");
  const normalizedFraction = fractionPart.padEnd(1, "0");

  return BigInt(integerPart) * USD_AMOUNT_SCALE + BigInt(normalizedFraction || "0");
}

function formatUsdCents(amountCents: bigint) {
  const integerPart = amountCents / USD_AMOUNT_SCALE;
  const fractionPart = (amountCents % USD_AMOUNT_SCALE).toString();

  return `${integerPart}.${fractionPart}`;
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
