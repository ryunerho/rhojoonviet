import { convertKrwToVnd, convertVndToKrw } from "@/lib/fx/money";
import {
  SPENDING_CATEGORIES,
  type OfflineTransactionDraft,
  type TransactionDraft,
} from "@/types/transactions";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validateOfflineTransactionDraft(body: Partial<OfflineTransactionDraft>) {
  if (!body.clientTransactionId || !isClientTransactionId(body.clientTransactionId)) {
    return "대기 항목 식별자를 확인해 주세요.";
  }

  if (!body.spentDate || !isIsoDate(body.spentDate)) {
    return "소비일자를 확인해 주세요.";
  }

  if (!body.category || !SPENDING_CATEGORIES.includes(body.category)) {
    return "카테고리를 확인해 주세요.";
  }

  if (body.inputCurrency !== "VND" && body.inputCurrency !== "KRW") {
    return "입력 통화를 확인해 주세요.";
  }

  if (!body.inputAmount || !isPositiveInteger(body.inputAmount)) {
    return "입력 금액을 확인해 주세요.";
  }

  if (body.memo !== null && body.memo !== undefined && typeof body.memo !== "string") {
    return "메모 형식을 확인해 주세요.";
  }

  return null;
}

export function isClientTransactionId(value: string) {
  return UUID_PATTERN.test(value);
}

export function convertOfflineTransactionDraft(
  body: OfflineTransactionDraft,
  vndToKrw: string,
  exchangeRateStatus: TransactionDraft["exchangeRateStatus"],
): TransactionDraft {
  const amountVnd = body.inputCurrency === "VND"
    ? body.inputAmount
    : convertKrwToVnd(body.inputAmount, vndToKrw);
  const amountKrw = body.inputCurrency === "KRW"
    ? body.inputAmount
    : convertVndToKrw(body.inputAmount, vndToKrw);

  return {
    spentDate: body.spentDate,
    category: body.category,
    amountVnd,
    amountKrw,
    inputCurrency: body.inputCurrency,
    inputAmount: body.inputAmount,
    vndToKrw,
    exchangeRateStatus,
    memo: body.memo ?? null,
  };
}

function isPositiveInteger(value: string) {
  return /^\d+$/.test(value) && BigInt(value) > BigInt(0);
}

function isIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
