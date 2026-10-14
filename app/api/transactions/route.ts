import { badRequest, internalServerError, jsonCreated, serviceUnavailable } from "@/lib/api/errors";
import { getCurrencyFractionDigits, isCurrencyCode } from "@/lib/fx/currency";
import { validateConvertedTransactionAmounts } from "@/lib/fx/transaction-amounts";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { isClientTransactionId } from "@/lib/transactions/offline-sync";
import { SPENDING_CATEGORIES, type TransactionDraft } from "@/types/transactions";

const TRANSACTION_SELECT =
  "id, spent_date, category, amount_vnd, amount_krw, input_currency, input_amount, input_to_krw, vnd_to_krw, exchange_rate_status, memo, created_at, updated_at";

export async function POST(request: Request) {
  const body = (await request.json()) as Partial<TransactionDraft>;
  const validationError = validateTransactionDraft(body);

  if (validationError) {
    return badRequest(validationError);
  }

  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return serviceUnavailable();
  }

  if (body.clientTransactionId) {
    const existing = await supabase
      .from("transactions")
      .select(TRANSACTION_SELECT)
      .eq("id", body.clientTransactionId)
      .maybeSingle();

    if (existing.error) {
      return internalServerError("소비 내역 중복 확인 중 오류가 발생했습니다.", existing.error);
    }

    if (existing.data) {
      return Response.json({ transaction: existing.data });
    }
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
    })
    .select(TRANSACTION_SELECT)
    .single();

  if (error) {
    if (error.code === "23505" && body.clientTransactionId) {
      return Response.json({ transaction: { id: body.clientTransactionId } });
    }

    return internalServerError("소비 내역 저장 중 오류가 발생했습니다.", error);
  }

  return jsonCreated({ transaction: data });
}

function validateTransactionDraft(body: Partial<TransactionDraft>) {
  if (body.clientTransactionId && !isClientTransactionId(body.clientTransactionId)) {
    return "소비 내역 식별자를 확인해 주세요.";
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

  if (body.memo !== null && body.memo !== undefined && typeof body.memo !== "string") {
    return "메모 형식을 확인해 주세요.";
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

function isIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
