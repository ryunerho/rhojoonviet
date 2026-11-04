import { badRequest, internalServerError, jsonCreated, jsonError, serviceUnavailable } from "@/lib/api/errors";
import {
  BANK_NOTIFICATION_NOT_PENDING,
  BANK_NOTIFICATION_NOT_PENDING_MESSAGE,
  isBankNotificationLinkError,
} from "@/lib/bank-notification/pending";
import { getCurrencyFractionDigits, isCurrencyCode } from "@/lib/fx/currency";
import { validateConvertedTransactionAmounts } from "@/lib/fx/transaction-amounts";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { isIsoDate, isUuid, readJsonObject, validateMemo } from "@/lib/validation/input";
import { SPENDING_CATEGORIES, type TransactionDraft } from "@/types/transactions";

const TRANSACTION_SELECT =
  "id, spent_date, category, amount_vnd, amount_krw, input_currency, input_amount, input_to_krw, vnd_to_krw, exchange_rate_status, memo, created_at, updated_at";

export async function POST(request: Request) {
  const body = await readJsonObject<TransactionDraft>(request);

  if (!body) {
    return badRequest("요청 형식을 확인해 주세요.");
  }

  const validationError = validateTransactionDraft(body);

  if (validationError) {
    return badRequest(validationError);
  }

  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return serviceUnavailable();
  }

  const { data, error } = await supabase
    .from("transactions")
    .insert({
      ...(body.clientTransactionId ? { id: body.clientTransactionId } : {}),
      user_id: null,
      spent_date: body.spentDate,
      category: body.category,
      amount_vnd: body.amountVnd,
      amount_krw: body.amountKrw,
      input_currency: body.inputCurrency,
      input_amount: body.inputAmount,
      input_to_krw: body.inputToKrw,
      vnd_to_krw: body.vndToKrw,
      exchange_rate_status: body.exchangeRateStatus,
      memo: body.memo ?? null,
      // 분류 대기 알림에서 등록하는 거래. DB 트리거가 같은 문장 안에서 알림을 registered로 바꾼다.
      ...(body.bankNotificationId ? { bank_notification_id: body.bankNotificationId } : {}),
    })
    .select(TRANSACTION_SELECT)
    .single();

  if (error) {
    if (isBankNotificationLinkError(error)) {
      return bankNotificationNotPending();
    }

    if (error.code === "23505" && body.clientTransactionId) {
      // 같은 요청 ID의 재전송(오프라인 재시도 등)은 unique 제약으로 감지해 기존 행을 돌려준다.
      const existing = await supabase
        .from("transactions")
        .select(TRANSACTION_SELECT)
        .eq("id", body.clientTransactionId)
        .maybeSingle();

      if (existing.error) {
        // 저장됐는지 확인하지 못했으므로 성공으로 응답하지 않는다(재시도하면 다시 확인한다).
        return internalServerError("소비 내역 저장 여부를 확인하지 못했습니다.", existing.error);
      }

      if (existing.data) {
        return Response.json({ transaction: existing.data });
      }

      // 같은 ID의 거래가 없는데 고유값 충돌이 났다면 다른 거래가 이미 이 알림에 연결된 것이다.
      if (body.bankNotificationId) {
        return bankNotificationNotPending();
      }

      return Response.json({ transaction: { id: body.clientTransactionId } });
    }

    if (error.code === "23505" && body.bankNotificationId) {
      return bankNotificationNotPending();
    }

    return internalServerError("소비 내역 저장 중 오류가 발생했습니다.", error);
  }

  return jsonCreated({ transaction: data });
}

function bankNotificationNotPending() {
  return jsonError(BANK_NOTIFICATION_NOT_PENDING_MESSAGE, 409, { code: BANK_NOTIFICATION_NOT_PENDING });
}

function validateTransactionDraft(body: Partial<TransactionDraft>) {
  if (body.clientTransactionId && !isUuid(body.clientTransactionId)) {
    return "소비 내역 식별자를 확인해 주세요.";
  }

  if (body.bankNotificationId !== undefined && body.bankNotificationId !== null && !isUuid(body.bankNotificationId)) {
    return "알림 식별자를 확인해 주세요.";
  }

  if (!body.spentDate || !isIsoDate(body.spentDate)) {
    return "소비일자를 확인해 주세요.";
  }

  if (!body.category || !SPENDING_CATEGORIES.includes(body.category)) {
    return "카테고리를 확인해 주세요.";
  }

  if (!body.amountVnd || !isPositiveInteger(body.amountVnd)) {
    return "VND 금액을 확인해 주세요.";
  }

  if (!body.amountKrw || !isPositiveInteger(body.amountKrw)) {
    return "KRW 금액을 확인해 주세요.";
  }

  if (!isCurrencyCode(body.inputCurrency)) {
    return "입력 통화를 확인해 주세요.";
  }

  if (!body.inputAmount || !isPositiveCurrencyAmount(body.inputAmount, body.inputCurrency)) {
    return "입력 금액을 확인해 주세요.";
  }

  if (!body.inputToKrw || !/^\d+(\.\d{1,8})?$/.test(body.inputToKrw) || Number(body.inputToKrw) <= 0) {
    return "입력 통화 환율을 확인해 주세요.";
  }

  if (!body.vndToKrw || !/^\d+(\.\d{1,8})?$/.test(body.vndToKrw) || Number(body.vndToKrw) <= 0) {
    return "환율을 확인해 주세요.";
  }

  if (body.exchangeRateStatus !== "정상" && body.exchangeRateStatus !== "이상") {
    return "환율 상태를 확인해 주세요.";
  }

  const consistencyError = validateConvertedTransactionAmounts({
    amountVnd: body.amountVnd,
    amountKrw: body.amountKrw,
    inputCurrency: body.inputCurrency,
    inputAmount: body.inputAmount,
    inputToKrw: body.inputToKrw,
    vndToKrw: body.vndToKrw,
  });

  if (consistencyError) {
    return consistencyError;
  }

  const memoError = validateMemo(body.memo);

  if (memoError) {
    return memoError;
  }

  return null;
}

function isPositiveInteger(value: string) {
  return /^\d+$/.test(value) && BigInt(value) > BigInt(0);
}

function isPositiveCurrencyAmount(value: string, currency: string) {
  const digits = getCurrencyFractionDigits(currency);
  const pattern = digits > 0 ? new RegExp(`^\\d{1,18}(?:\\.\\d{1,${digits}})?$`) : /^\d{1,18}$/;
  return pattern.test(value) && Number(value) > 0;
}
