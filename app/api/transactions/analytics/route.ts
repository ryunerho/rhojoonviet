import { badRequest, internalServerError, jsonOk } from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { isIsoDate } from "@/lib/validation/input";
import type { AnalyticsResponse } from "@/types/analytics";
import type { CalendarTransaction } from "@/types/calendar";

// The analytics view requests one calendar month at a time.
const MAX_RANGE_DAYS = 31;
const PAGE_SIZE = 1000;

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

  // Supabase returns at most 1000 rows per request, so read in pages.
  const rows: TransactionRow[] = [];
  const ids = new Set<string>();
  let expectedCount: number | null = null;

  try {
    do {
      const { data, error, count } = await supabase
        .from("transactions")
        .select(
          "id, spent_date, category, amount_vnd, amount_krw, input_currency, input_amount, input_to_krw, vnd_to_krw, memo",
          { count: "exact" },
        )
        .is("user_id", null)
        .gte("spent_date", from)
        .lte("spent_date", to)
        .order("spent_date", { ascending: true })
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(rows.length, rows.length + PAGE_SIZE - 1);

      if (error) {
        throw error;
      }

      if (count === null || !Number.isSafeInteger(count) || count < 0 || !Array.isArray(data)) {
        throw new Error("Analytics row count could not be verified.");
      }

      expectedCount ??= count;

      if (count !== expectedCount || rows.length + data.length > expectedCount
        || (data.length === 0 && rows.length < expectedCount)) {
        throw new Error("Analytics row count changed or a page is missing.");
      }

      for (const row of data as TransactionRow[]) {
        if (typeof row.id !== "string" || !row.id || ids.has(row.id)) {
          throw new Error("Analytics rows contain a missing or duplicate ID.");
        }

        ids.add(row.id);
        rows.push(row);
      }
    } while (rows.length < expectedCount);
  } catch (error) {
    return internalServerError("분석 데이터를 불러오지 못했습니다.", error);
  }

  return jsonOk<AnalyticsResponse>({
    transactions: rows.map(mapTransactionRow),
    supabaseConfigured: true,
  });
}

function countDaysInclusive(from: string, to: string) {
  const [fromYear, fromMonth, fromDay] = from.split("-").map(Number);
  const [toYear, toMonth, toDay] = to.split("-").map(Number);
  const diff = Date.UTC(toYear, toMonth - 1, toDay) - Date.UTC(fromYear, fromMonth - 1, fromDay);

  return diff / 86_400_000 + 1;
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
