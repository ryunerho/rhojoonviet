import { badRequest, internalServerError, jsonOk } from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import type { AnalyticsResponse } from "@/types/analytics";
import type { CalendarTransaction } from "@/types/calendar";

type TransactionRow = {
  id: string;
  spent_date: string;
  category: CalendarTransaction["category"];
  amount_vnd: string | number;
  amount_krw: string | number;
  input_currency: CalendarTransaction["inputCurrency"];
  input_amount: string | number;
  vnd_to_krw: string | number;
  exchange_rate_status: CalendarTransaction["exchangeRateStatus"];
  memo: string | null;
  created_at: string;
  updated_at: string;
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  if (!from || !to || !isIsoDate(from) || !isIsoDate(to)) {
    return badRequest("시작일과 종료일을 YYYY-MM-DD 형식으로 입력해 주세요.");
  }

  if (from > to) {
    return badRequest("시작일은 종료일보다 늦을 수 없습니다.");
  }

  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return jsonOk<AnalyticsResponse>({
      transactions: [],
      supabaseConfigured: false,
    });
  }

  const { data, error } = await supabase
    .from("transactions")
    .select(
      "id, spent_date, category, amount_vnd, amount_krw, input_currency, input_amount, vnd_to_krw, exchange_rate_status, memo, created_at, updated_at",
    )
    .is("user_id", null)
    .gte("spent_date", from)
    .lte("spent_date", to)
    .order("spent_date", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    return internalServerError("분석 데이터를 불러오지 못했습니다.", error);
  }

  return jsonOk<AnalyticsResponse>({
    transactions: ((data ?? []) as TransactionRow[]).map(mapTransactionRow),
    supabaseConfigured: true,
  });
}

function isIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function mapTransactionRow(row: TransactionRow): CalendarTransaction {
  return {
    id: row.id,
    spentDate: row.spent_date,
    category: row.category,
    amountVnd: row.amount_vnd.toString(),
    amountKrw: row.amount_krw.toString(),
    inputCurrency: row.input_currency,
    inputAmount: row.input_amount.toString(),
    vndToKrw: row.vnd_to_krw.toString(),
    exchangeRateStatus: row.exchange_rate_status,
    memo: row.memo,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
