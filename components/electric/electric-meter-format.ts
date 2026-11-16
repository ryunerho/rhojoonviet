// 계량기 수치 입력·표시 형식(천 단위 쉼표, 소수 둘째 자리까지).
import { formatIntegerString } from "@/lib/fx/money";

export function sanitizeMeterInput(value: string) {
  const normalized = value.replace(/,/g, "").replace(/[^\d.]/g, "");
  const hasDecimalPoint = normalized.includes(".");
  const [integerPart = "", ...fractionParts] = normalized.split(".");
  const integer = integerPart.replace(/^0+(?=\d)/, "");
  const fraction = fractionParts.join("").slice(0, 2);

  if (hasDecimalPoint) {
    return `${integer || "0"}.${fraction}`;
  }

  return integer;
}

export function formatMeterDisplay(value: string | null | undefined) {
  if (!value) {
    return "";
  }

  const normalized = value.trim().replace(/,/g, "");

  if (!normalized) {
    return "";
  }

  const hasDecimalPoint = normalized.includes(".");
  const [integerPart = "0", fractionPart = ""] = normalized.split(".");
  const formattedInteger = formatIntegerString(integerPart || "0");

  if (hasDecimalPoint) {
    return `${formattedInteger}.${fractionPart}`;
  }

  return formattedInteger;
}
