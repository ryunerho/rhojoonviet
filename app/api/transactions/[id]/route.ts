import { NextResponse } from "next/server";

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
  memo?: string | null;
};

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const body = (await request.json()) as UpdateTransactionBody;
  const validationError = validateUpdateBody(body);

  if (validationError) {
    return NextResponse.json({ error: validationError }, { status: 400 });
  }

  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return NextResponse.json({ error: "Supabase 환경변수가 설정되지 않았습니다." }, { status: 503 });
  }

  const { data: currentTransaction, error: currentError } = await supabase
    .from("transactions")
    .select("vnd_to_krw")
    .eq("id", id)
    .is("user_id", null)
    .maybeSingle();

  if (currentError) {
    return NextResponse.json({ error: currentError.message }, { status: 500 });
  }

  if (!currentTransaction) {
    return NextResponse.json({ error: "수정할 소비 내역을 찾을 수 없습니다." }, { status: 404 });
  }

  const consistencyError = validateConvertedTransactionAmounts({
    amountVnd: body.amountVnd as string,
    amountKrw: body.amountKrw as string,
    inputCurrency: body.inputCurrency as "VND" | "KRW",
    inputAmount: body.inputAmount as string,
    vndToKrw: currentTransaction.vnd_to_krw.toString(),
  });

  if (consistencyError) {
    return NextResponse.json({ error: consistencyError }, { status: 400 });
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
      memo: body.memo,
    })
    .eq("id", id)
    .is("user_id", null)
    .select(
      "id, spent_date, category, amount_vnd, amount_krw, input_currency, input_amount, vnd_to_krw, exchange_rate_status, memo, created_at, updated_at",
    )
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!data) {
    return NextResponse.json({ error: "수정할 소비 내역을 찾을 수 없습니다." }, { status: 404 });
  }

  return NextResponse.json({ transaction: data });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return NextResponse.json({ error: "Supabase 환경변수가 설정되지 않았습니다." }, { status: 503 });
  }

  const { data, error } = await supabase
    .from("transactions")
    .delete()
    .eq("id", id)
    .is("user_id", null)
    .select("id")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!data) {
    return NextResponse.json({ error: "삭제할 소비 내역을 찾을 수 없습니다." }, { status: 404 });
  }

  return NextResponse.json({ deleted: true });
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

  if (body.inputCurrency !== "VND" && body.inputCurrency !== "KRW") {
    return "입력 통화를 확인해 주세요.";
  }

  if (!body.inputAmount || !isPositiveInteger(body.inputAmount)) {
    return "입력 금액을 확인해 주세요.";
  }

  if (body.inputCurrency === "VND" && body.inputAmount !== body.amountVnd) {
    return "입력 통화가 VND이면 입력 금액은 VND 금액과 같아야 합니다.";
  }

  if (body.inputCurrency === "KRW" && body.inputAmount !== body.amountKrw) {
    return "입력 통화가 KRW이면 입력 금액은 KRW 금액과 같아야 합니다.";
  }

  if (body.memo !== null && body.memo !== undefined && typeof body.memo !== "string") {
    return "메모 형식을 확인해 주세요.";
  }

  return null;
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
