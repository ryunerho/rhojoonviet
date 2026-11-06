import { getCurrencyFractionDigits, isCurrencyCode, type CurrencyCode } from "@/lib/fx/currency";
import { calculateTransactionAmounts } from "@/lib/fx/transaction-amounts";
import type { TransactionDraft } from "@/types/transactions";

// 거래 기록(GLOSSARY.md): DB transactions 한 행. 저장 금액 6필드를 만들고 검사하는 규칙을 이 module에 모은다.
// Task 85(1a)에서는 기존 코드가 아직 쓰지 않는다. 서버 route·offline-sync는 1b, 클라이언트는 1c에서 옮긴다.

/** 거래 저장·수정 응답에 돌려주는 열. */
export const TRANSACTION_RECORD_SELECT =
  "id, spent_date, category, amount_vnd, amount_krw, input_currency, input_amount, input_to_krw, vnd_to_krw, exchange_rate_status, memo, created_at, updated_at";

/** 저장 금액 6필드. VND·KRW는 정수 문자열, 입력 금액은 통화별 소수 자릿수, 환율은 소수 8자리까지. */
export type TransactionRecordAmounts = {
  amountVnd: string;
  amountKrw: string;
  inputCurrency: CurrencyCode;
  inputAmount: string;
  inputToKrw: string;
  vndToKrw: string;
};

/** 0보다 큰 정수 문자열(앞자리 0 허용). transactions/route.ts·[id]/route.ts와 같은 규칙. */
export function isPositiveIntegerAmount(value: string) {
  return /^\d+$/.test(value) && BigInt(value) > BigInt(0);
}

/** 0보다 큰 입력 금액. 정수 18자리, 소수는 통화의 ISO 자릿수까지. */
export function isPositiveCurrencyAmount(value: string, currency: CurrencyCode) {
  const digits = getCurrencyFractionDigits(currency);
  const pattern = digits > 0 ? new RegExp(`^\\d{1,18}(?:\\.\\d{1,${digits}})?$`) : /^\d{1,18}$/;
  return pattern.test(value) && Number(value) > 0;
}

/** 저장할 수 있는 환율: 소수 8자리까지, 0보다 큼. 앞뒤 공백은 허용하지 않는다. */
export function isStoredRate(value: unknown): value is string {
  return typeof value === "string" && /^\d+(\.\d{1,8})?$/.test(value) && Number(value) > 0;
}

/** 금액 4필드(VND·KRW·입력 통화·입력 금액) 형식 검사. 저장(POST)·수정(PATCH) 공통. 오류 문구 또는 null. */
export function validateTransactionAmountFields(body: {
  amountVnd?: unknown;
  amountKrw?: unknown;
  inputCurrency?: unknown;
  inputAmount?: unknown;
}) {
  if (typeof body.amountVnd !== "string" || !body.amountVnd || !isPositiveIntegerAmount(body.amountVnd)) {
    return "VND 금액을 확인해 주세요.";
  }

  if (typeof body.amountKrw !== "string" || !body.amountKrw || !isPositiveIntegerAmount(body.amountKrw)) {
    return "KRW 금액을 확인해 주세요.";
  }

  if (!isCurrencyCode(body.inputCurrency)) {
    return "입력 통화를 확인해 주세요.";
  }

  if (typeof body.inputAmount !== "string" || !body.inputAmount || !isPositiveCurrencyAmount(body.inputAmount, body.inputCurrency)) {
    return "입력 금액을 확인해 주세요.";
  }

  return null;
}

/** 요청에 담긴 환율 2필드 검사(새 거래 저장용). 수정은 저장 당시 환율을 쓰므로 검사하지 않는다(D-014). */
export function validateTransactionRateFields(body: { inputToKrw?: unknown; vndToKrw?: unknown }) {
  if (!isStoredRate(body.inputToKrw)) {
    return "입력 통화 환율을 확인해 주세요.";
  }

  if (!isStoredRate(body.vndToKrw)) {
    return "환율을 확인해 주세요.";
  }

  return null;
}

/**
 * 저장 당시 입력 통화 환율. 옛 거래(input_to_krw 없음)는 VND면 vnd_to_krw, KRW면 1로 본다. 그 밖은 null.
 * 수정 API([id]/route.ts)와 수정 시트(transaction-edit-sheet.tsx)가 같은 값을 써야 캐시와 DB가 맞는다.
 */
export function resolveStoredInputToKrw(record: {
  inputCurrency: CurrencyCode;
  inputToKrw: string | null | undefined;
  vndToKrw: string;
}) {
  if (record.inputToKrw !== null && record.inputToKrw !== undefined) return record.inputToKrw;
  if (record.inputCurrency === "VND") return record.vndToKrw;
  if (record.inputCurrency === "KRW") return "1";
  return null;
}

/** 입력 금액과 저장 환율로 저장 금액 6필드를 만든다. 환산할 수 없으면(금액이 비거나 반올림해 0 등) null. */
export function buildTransactionRecordAmounts(input: {
  inputCurrency: CurrencyCode;
  inputAmount: string;
  inputToKrw: string;
  vndToKrw: string;
}): TransactionRecordAmounts | null {
  let amounts;

  try {
    amounts = calculateTransactionAmounts(input.inputAmount, input.inputCurrency, input.inputToKrw, input.vndToKrw);
  } catch {
    return null;
  }

  // 서버는 0 이하 금액을 거부한다(DB numeric(18, 0) > 0). 반올림으로 0이 되면 저장할 수 없는 금액이다.
  if (!isPositiveIntegerAmount(amounts.amountVnd) || !isPositiveIntegerAmount(amounts.amountKrw)) return null;

  return {
    amountVnd: amounts.amountVnd,
    amountKrw: amounts.amountKrw,
    inputCurrency: input.inputCurrency,
    inputAmount: input.inputAmount,
    inputToKrw: input.inputToKrw,
    vndToKrw: input.vndToKrw,
  };
}

/** 검사를 마친 거래를 transactions insert 행으로 바꾼다. 거래 저장 API와 오프라인 동기화 API 공통. */
export function toTransactionInsertRow(draft: TransactionDraft) {
  return {
    ...(draft.clientTransactionId ? { id: draft.clientTransactionId } : {}),
    user_id: null,
    spent_date: draft.spentDate,
    category: draft.category,
    amount_vnd: draft.amountVnd,
    amount_krw: draft.amountKrw,
    input_currency: draft.inputCurrency,
    input_amount: draft.inputAmount,
    input_to_krw: draft.inputToKrw,
    vnd_to_krw: draft.vndToKrw,
    exchange_rate_status: draft.exchangeRateStatus,
    memo: draft.memo ?? null,
    // 분류 대기 알림에서 등록하는 거래. DB 트리거가 같은 문장 안에서 알림을 registered로 바꾼다.
    ...(draft.bankNotificationId ? { bank_notification_id: draft.bankNotificationId } : {}),
  };
}
