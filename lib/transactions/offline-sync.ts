import { getCurrencyFractionDigits, isCurrencyCode } from "@/lib/fx/currency";
import { convertCurrencyToKrw, convertKrwToVnd } from "@/lib/fx/money";
import {
  SPENDING_CATEGORIES,
  type OfflineTransactionDraft,
  type TransactionDraft,
} from "@/types/transactions";
import { isIsoDate, isUuid, validateMemo } from "@/lib/validation/input";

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

  if (!isCurrencyCode(body.inputCurrency)) {
    return "입력 통화를 확인해 주세요.";
  }

  if (!body.inputAmount || !isPositiveCurrencyAmount(body.inputAmount, body.inputCurrency)) {
    return "입력 금액을 확인해 주세요.";
  }

  const memoError = validateMemo(body.memo);

  if (memoError) {
    return memoError;
  }

  return null;
}

export function isClientTransactionId(value: string) {
  return isUuid(value);
}

export function convertOfflineTransactionDraft(
  body: OfflineTransactionDraft,
  vndToKrw: string,
  ratesToKrw: Record<string, string>,
  exchangeRateStatus: TransactionDraft["exchangeRateStatus"],
): TransactionDraft {
  const inputToKrw = ratesToKrw[body.inputCurrency];
  if (!inputToKrw) throw new Error("입력 통화의 환율을 사용할 수 없습니다.");
  const amountKrw = convertCurrencyToKrw(body.inputAmount, body.inputCurrency, inputToKrw);
  const amountVnd = convertKrwToVnd(amountKrw, vndToKrw);

  return {
    spentDate: body.spentDate,
    category: body.category,
    amountVnd,
    amountKrw,
    inputCurrency: body.inputCurrency,
    inputAmount: body.inputAmount,
    inputToKrw,
    vndToKrw,
    exchangeRateStatus,
    memo: body.memo ?? null,
  };
}

function isPositiveCurrencyAmount(value: string, currency: string) {
  const digits = getCurrencyFractionDigits(currency);
  const pattern = digits > 0 ? new RegExp(`^\\d{1,18}(?:\\.\\d{1,${digits}})?$`) : /^\d{1,18}$/;
  return pattern.test(value) && Number(value) > 0;
}
