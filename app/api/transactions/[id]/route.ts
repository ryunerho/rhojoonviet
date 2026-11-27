import {
  badRequest,
  internalServerError,
  invalidIdResponse,
  invalidRequestFormat,
  jsonOk,
  notFound,
  serviceUnavailable,
} from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import type { CurrencyCode } from "@/lib/fx/currency";
import { validateConvertedTransactionAmounts } from "@/lib/fx/transaction-amounts";
import {
  TRANSACTION_RECORD_SELECT,
  resolveStoredInputToKrw,
  validateTransactionAmountFields,
} from "@/lib/transactions/transaction-record";
import { isIsoDate, readJsonObject, validateMemo } from "@/lib/validation/input";
import { SPENDING_CATEGORIES } from "@/types/transactions";

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

const INVALID_ID_MESSAGE = "소비 내역 식별자를 확인해 주세요.";

type UpdateTransactionBody = {
  spentDate?: string;
  category?: string;
  amountVnd?: string;
  amountKrw?: string;
  inputCurrency?: string;
  inputAmount?: string;
  memo?: string | null;
};

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;

  const invalidId = invalidIdResponse(id, INVALID_ID_MESSAGE);

  if (invalidId) return invalidId;

  const body = await readJsonObject<UpdateTransactionBody>(request);

  if (!body) {
    return invalidRequestFormat();
  }

  const validationError = validateUpdateBody(body);

  if (validationError) {
    return badRequest(validationError);
  }

  const supabase = getSupabaseAdminClient();

  if (!supabase) return serviceUnavailable();

  const { data: currentTransaction, error: currentError } = await supabase
    .from("transactions")
    .select("vnd_to_krw, input_currency, input_to_krw")
    .eq("id", id)
    .is("user_id", null)
    .maybeSingle();

  if (currentError) {
    return internalServerError("소비 내역 조회 중 오류가 발생했습니다.", currentError);
  }

  if (!currentTransaction) {
    return notFound("수정할 소비 내역을 찾을 수 없습니다.");
  }

  // 입력 통화와 환율은 저장 당시 값을 그대로 쓴다(D-014). 요청에 환율이 와도 쓰지 않는다.
  const storedCurrency = currentTransaction.input_currency as string | null;

  if (storedCurrency && body.inputCurrency !== storedCurrency) {
    return badRequest("입력 통화는 수정할 수 없습니다.");
  }

  // validateUpdateBody를 통과했으므로 inputCurrency는 지원 통화다.
  const inputCurrency = body.inputCurrency as CurrencyCode;
  const vndToKrw = currentTransaction.vnd_to_krw.toString();
  const inputToKrw = resolveStoredInputToKrw({
    inputCurrency,
    inputToKrw: currentTransaction.input_to_krw?.toString(),
    vndToKrw,
  });
  const consistencyError = validateConvertedTransactionAmounts({
    amountVnd: body.amountVnd as string,
    amountKrw: body.amountKrw as string,
    inputCurrency,
    inputAmount: body.inputAmount as string,
    inputToKrw: inputToKrw ?? undefined,
    vndToKrw,
  });

  if (consistencyError) {
    return badRequest(consistencyError);
  }

  const { data, error } = await supabase
    .from("transactions")
    .update({
      spent_date: body.spentDate,
      category: body.category,
      amount_vnd: body.amountVnd,
      amount_krw: body.amountKrw,
      input_currency: body.inputCurrency,
      input_amount: body.inputAmount,
      input_to_krw: inputToKrw,
      memo: body.memo,
    })
    .eq("id", id)
    .is("user_id", null)
    .select(TRANSACTION_RECORD_SELECT)
    .maybeSingle();

  if (error) {
    return internalServerError("소비 내역 수정 중 오류가 발생했습니다.", error);
  }

  if (!data) {
    return notFound("수정할 소비 내역을 찾을 수 없습니다.");
  }

  return jsonOk({ transaction: data });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { id } = await context.params;

  const invalidId = invalidIdResponse(id, INVALID_ID_MESSAGE);

  if (invalidId) return invalidId;
  const supabase = getSupabaseAdminClient();
  if (!supabase) return serviceUnavailable();

  const { data, error } = await supabase
    .from("transactions")
    .delete()
    .eq("id", id)
    .is("user_id", null)
    .select("id")
    .maybeSingle();

  if (error) {
    return internalServerError("소비 내역 삭제 중 오류가 발생했습니다.", error);
  }

  if (!data) {
    return notFound("삭제할 소비 내역을 찾을 수 없습니다.");
  }

  return jsonOk({ deleted: true });
}

function validateUpdateBody(body: Partial<UpdateTransactionBody>) {
  if (!body.spentDate || !isIsoDate(body.spentDate)) {
    return "소비일자를 입력해 주세요.";
  }

  if (!body.category || !SPENDING_CATEGORIES.includes(body.category as never)) {
    return "카테고리를 확인해 주세요.";
  }

  const amountError = validateTransactionAmountFields(body);

  if (amountError) {
    return amountError;
  }

  const memoError = validateMemo(body.memo);

  if (memoError) {
    return memoError;
  }

  return null;
}
