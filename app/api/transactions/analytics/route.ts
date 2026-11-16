import { badRequest, internalServerError, jsonOk } from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import {
  readTransactionLookupRows,
  toCalendarTransaction,
  type TransactionLookupRow,
} from "@/lib/transactions/transaction-lookup";
import { isIsoDate } from "@/lib/validation/input";
import type { AnalyticsResponse } from "@/types/analytics";

// The analytics view requests one calendar month at a time.
const MAX_RANGE_DAYS = 31;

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

  if (countDaysInclusive(from, to) > MAX_RANGE_DAYS) {
    return badRequest(`조회 기간은 최대 ${MAX_RANGE_DAYS}일입니다.`);
  }

  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return jsonOk<AnalyticsResponse>({
      transactions: [],
      supabaseConfigured: false,
    });
  }

  // Supabase returns at most 1000 rows per request, so read in verified pages.
  let rows: TransactionLookupRow[];

  try {
    rows = await readTransactionLookupRows(supabase, { gte: from, lte: to });
  } catch (error) {
    return internalServerError("분석 데이터를 불러오지 못했습니다.", error);
  }

  return jsonOk<AnalyticsResponse>({
    transactions: rows.map(toCalendarTransaction),
    supabaseConfigured: true,
  });
}

function countDaysInclusive(from: string, to: string) {
  const [fromYear, fromMonth, fromDay] = from.split("-").map(Number);
  const [toYear, toMonth, toDay] = to.split("-").map(Number);
  const diff = Date.UTC(toYear, toMonth - 1, toDay) - Date.UTC(fromYear, fromMonth - 1, fromDay);

  return diff / 86_400_000 + 1;
}

