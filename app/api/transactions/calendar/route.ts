import { badRequest, internalServerError, jsonOk } from "@/lib/api/errors";
import { getMonthRange, isMonthValue } from "@/lib/calendar/date";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import type { CalendarMonthResponse, CalendarTransaction } from "@/types/calendar";

type TransactionRow = {
  id: string;
  spent_date: string;
  category: CalendarTransaction["category"];
  amount_vnd: string | number;
  amount_krw: string | number;
  input_currency: CalendarTransaction["inputCurrency"];
  input_amount: string | number;
  input_to_krw: string | number | null;
  vnd_to_krw: string | number;
  memo: string | null;
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const month = searchParams.get("month");

  if (!month || !isMonthValue(month)) {
    return badRequest("조회할 월을 YYYY-MM 형식으로 입력해 주세요.");
  }

  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return jsonOk<CalendarMonthResponse>({
      transactions: [],
      supabaseConfigured: false,
    });
  }

  const range = getMonthRange(month);
  const { data, error } = await supabase
    .from("transactions")
    .select(
      "id, spent_date, category, amount_vnd, amount_krw, input_currency, input_amount, input_to_krw, vnd_to_krw, memo",
    )
    .is("user_id", null)
    .gte("spent_date", range.start)
    .lt("spent_date", range.end)
    .order("spent_date", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    return internalServerError("달력 데이터를 불러오지 못했습니다.", error);
  }

  const transactions = ((data ?? []) as TransactionRow[]).map(mapTransactionRow);

  return jsonOk<CalendarMonthResponse>({
    transactions,
    supabaseConfigured: true,
  });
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
    inputToKrw: row.input_to_krw?.toString() ?? null,
    vndToKrw: row.vnd_to_krw.toString(),
    memo: row.memo,
  };
}
