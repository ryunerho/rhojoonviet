import { badRequest, internalServerError, jsonOk } from "@/lib/api/errors";
import { getMonthRange, isMonthValue } from "@/lib/calendar/date";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import {
  readTransactionLookupRows,
  toCalendarTransaction,
  type TransactionLookupRow,
} from "@/lib/transactions/transaction-lookup";
import type { CalendarMonthResponse } from "@/types/calendar";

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
  // Supabase는 한 요청에 최대 1000행만 주므로, 한 달 전체를 검증된 페이지로 나눠 읽는다(일부만 받은 합계 방지).
  let rows: TransactionLookupRow[];

  try {
    rows = await readTransactionLookupRows(supabase, { gte: range.start, lt: range.end });
  } catch (error) {
    return internalServerError("달력 데이터를 불러오지 못했습니다.", error);
  }

  const transactions = rows.map(toCalendarTransaction);

  return jsonOk<CalendarMonthResponse>({
    transactions,
    supabaseConfigured: true,
  });
}
