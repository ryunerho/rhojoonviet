import {
  badRequest,
  internalServerError,
  jsonCreated,
  jsonOk,
  serviceUnavailable,
} from "@/lib/api/errors";
import { getCurrentExchangeRates } from "@/lib/fx/server-exchange-rate";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { readJsonObject } from "@/lib/validation/input";
import {
  convertOfflineTransactionDraft,
  validateOfflineTransactionDraft,
} from "@/lib/transactions/offline-sync";
import type {
  OfflineTransactionDraft,
  OfflineTransactionSyncResult,
} from "@/types/transactions";

export async function POST(request: Request) {
  const body = await readJsonObject<OfflineTransactionDraft>(request);

  if (!body) {
    return badRequest("요청 형식을 확인해 주세요.");
  }

  const validationError = validateOfflineTransactionDraft(body);

  if (validationError) {
    return badRequest(validationError);
  }

  const draft = body as OfflineTransactionDraft;
  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return serviceUnavailable();
  }

  const existing = await supabase
    .from("transactions")
    .select("id")
    .eq("id", draft.clientTransactionId)
    .maybeSingle();

  if (existing.error) {
    return internalServerError("대기 중인 소비 내역 확인 중 오류가 발생했습니다.", existing.error);
  }

  if (existing.data) {
    return jsonOk<OfflineTransactionSyncResult>({
      clientTransactionId: draft.clientTransactionId,
      status: "already_saved",
    });
  }

  let quote;

  try {
    quote = await getCurrentExchangeRates();
  } catch (error) {
    return internalServerError("동기화에 필요한 환율을 조회하지 못했습니다.", error, 503);
  }

  const converted = convertOfflineTransactionDraft(draft, quote.vndToKrw, quote.ratesToKrw, quote.status);
  const { error } = await supabase.from("transactions").insert({
    id: draft.clientTransactionId,
    user_id: null,
    spent_date: converted.spentDate,
    category: converted.category,
    amount_vnd: converted.amountVnd,
    amount_krw: converted.amountKrw,
    input_currency: converted.inputCurrency,
    input_amount: converted.inputAmount,
    input_to_krw: converted.inputToKrw,
    vnd_to_krw: converted.vndToKrw,
    exchange_rate_status: converted.exchangeRateStatus,
    memo: converted.memo,
  });

  if (error) {
    if (error.code === "23505") {
      return jsonOk<OfflineTransactionSyncResult>({
        clientTransactionId: draft.clientTransactionId,
        status: "already_saved",
      });
    }

    return internalServerError("대기 중인 소비 내역 저장 중 오류가 발생했습니다.", error);
  }

  return jsonCreated<OfflineTransactionSyncResult>({
    clientTransactionId: draft.clientTransactionId,
    status: "saved",
  });
}
