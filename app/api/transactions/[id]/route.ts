import { badRequest, internalServerError, jsonOk, notFound, serviceUnavailable } from "@/lib/api/errors";
import { getCurrencyFractionDigits, isCurrencyCode } from "@/lib/fx/currency";
import { validateConvertedTransactionAmounts } from "@/lib/fx/transaction-amounts";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { SPENDING_CATEGORIES } from "@/types/transactions";

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

type UpdateTransactionBody = {
  spentDate?: string;
  category?: string;
  amountVnd?: string;
  amountKrw?: string;
  inputCurrency?: string;
  inputAmount?: string;
  inputToKrw?: string;
  memo?: string | null;
};

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const body = (await request.json()) as UpdateTransactionBody;
  const validationError = validateUpdateBody(body);

  if (validationError) {
    return badRequest(validationError);
  }

  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return serviceUnavailable();
  }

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

  const inputToKrw = body.inputToKrw
    ?? currentTransaction.input_to_krw?.toString()
    ?? (body.inputCurrency === "VND" ? currentTransaction.vnd_to_krw.toString() : body.inputCurrency === "KRW" ? "1" : undefined);
  const consistencyError = validateConvertedTransactionAmounts({
    amountVnd: body.amountVnd as string,
    amountKrw: body.amountKrw as string,
    inputCurrency: body.inputCurrency as string,
    inputAmount: body.inputAmount as string,
    inputToKrw,
    vndToKrw: currentTransaction.vnd_to_krw.toString(),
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
      input_to_krw: inputToKrw ?? null,
      memo: body.memo,
    })
    .eq("id", id)
    .is("user_id", null)
    .select(
      "id, spent_date, category, amount_vnd, amount_krw, input_currency, input_amount, input_to_krw, vnd_to_krw, exchange_rate_status, memo, created_at, updated_at",
    )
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
  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return serviceUnavailable();
  }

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

function validateUpdateBody(body: UpdateTransactionBody) {
  if (!body.spentDate || !isIsoDate(body.spentDate)) {
    return "소비일자를 입력해 주세요.";
  }

  if (!body.category || !SPENDING_CATEGORIES.includes(body.category as never)) {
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

  if (body.inputToKrw && (!/^\d+(\.\d{1,8})?$/.test(body.inputToKrw) || Number(body.inputToKrw) <= 0)) {
    return "입력 통화 환율을 확인해 주세요.";
  }

  if (body.memo !== null && body.memo !== undefined && typeof body.memo !== "string") {
    return "메모 형식을 확인해 주세요.";
  }

  return null;
}

function isPositiveCurrencyAmount(value: string, currency: string) {
  const digits = getCurrencyFractionDigits(currency);
  const pattern = digits > 0 ? new RegExp(`^\\d{1,18}(?:\\.\\d{1,${digits}})?$`) : /^\d{1,18}$/;
  return pattern.test(value) && Number(value) > 0;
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
