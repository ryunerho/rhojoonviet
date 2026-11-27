import {
  badRequest,
  internalServerError,
  invalidRequestFormat,
  jsonCreated,
  jsonError,
  serviceUnavailable,
} from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import {
  BANK_NOTIFICATION_NOT_PENDING,
  BANK_NOTIFICATION_NOT_PENDING_MESSAGE,
  isBankNotificationLinkError,
} from "@/lib/bank-notification/pending";
import { validateConvertedTransactionAmounts } from "@/lib/fx/transaction-amounts";
import {
  TRANSACTION_RECORD_SELECT,
  toTransactionInsertRow,
  validateTransactionAmountFields,
  validateTransactionRateFields,
} from "@/lib/transactions/transaction-record";
import { isIsoDate, isUuid, readJsonObject, validateMemo } from "@/lib/validation/input";
import { SPENDING_CATEGORIES, type TransactionDraft } from "@/types/transactions";

export async function POST(request: Request) {
  const body = await readJsonObject<TransactionDraft>(request);

  if (!body) {
    return invalidRequestFormat();
  }

  const validationError = validateTransactionDraft(body);

  if (validationError) {
    return badRequest(validationError);
  }

  const supabase = getSupabaseAdminClient();

  if (!supabase) return serviceUnavailable();

  const { data, error } = await supabase
    .from("transactions")
    .insert(toTransactionInsertRow(body as TransactionDraft))
    .select(TRANSACTION_RECORD_SELECT)
    .single();

  if (error) {
    if (isBankNotificationLinkError(error)) {
      return bankNotificationNotPending();
    }

    if (error.code === "23505" && body.clientTransactionId) {
      // 같은 요청 ID의 재전송(오프라인 재시도 등)은 unique 제약으로 감지해 기존 행을 돌려준다.
      const existing = await supabase
        .from("transactions")
        .select(TRANSACTION_RECORD_SELECT)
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

  const fieldError = validateTransactionAmountFields(body) ?? validateTransactionRateFields(body);

  if (fieldError) {
    return fieldError;
  }

  if (body.exchangeRateStatus !== "정상" && body.exchangeRateStatus !== "이상") {
    return "환율 상태를 확인해 주세요.";
  }

  // 위 검사를 통과했으므로 금액·통화·환율 필드는 형식이 맞는 문자열이다.
  const consistencyError = validateConvertedTransactionAmounts({
    amountVnd: body.amountVnd as string,
    amountKrw: body.amountKrw as string,
    inputCurrency: body.inputCurrency as TransactionDraft["inputCurrency"],
    inputAmount: body.inputAmount as string,
    inputToKrw: body.inputToKrw as string,
    vndToKrw: body.vndToKrw as string,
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
