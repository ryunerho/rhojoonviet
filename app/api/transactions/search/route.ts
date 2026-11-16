import { badRequest, internalServerError, jsonOk } from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { memoMatchesKeyword, toMemoLikePattern } from "@/lib/transactions/memo-search";
import {
  TRANSACTION_LOOKUP_SELECT,
  toCalendarTransaction,
  type TransactionLookupRow,
} from "@/lib/transactions/transaction-lookup";
import type { CalendarTransaction } from "@/types/calendar";

type SearchResponse = {
  transactions: CalendarTransaction[];
  supabaseConfigured: boolean;
};

const searchLimit = 50;
// `*` 검색은 DB가 한 글자 와일드카드로 찾은 행을 다시 거르므로 50개를 채울 때까지 다음 페이지를 읽는다.
// 거의 모든 메모에 걸리는 검색어가 오래 돌지 않도록 읽는 양을 제한한다(200행 × 최대 10페이지). 한도에 닿으면 찾은 만큼 돌려준다.
const wildcardPageSize = 200;
const wildcardMaxPages = 10;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const memo = searchParams.get("memo")?.trim() ?? "";

  if (!memo) {
    return badRequest("검색어를 입력해 주세요.");
  }

  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return jsonOk<SearchResponse>({
      transactions: [],
      supabaseConfigured: false,
    });
  }

  const pattern = `%${toMemoLikePattern(memo)}%`;
  // 최신순. id를 마지막 정렬 키로 둬 페이지 사이 순서를 고정한다.
  const searchQuery = () => supabase
    .from("transactions")
    .select(TRANSACTION_LOOKUP_SELECT)
    .is("user_id", null)
    .not("memo", "is", null)
    .ilike("memo", pattern)
    .order("spent_date", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });

  if (!memo.includes("*")) {
    const { data, error } = await searchQuery().limit(searchLimit);

    if (error) {
      return internalServerError("검색 중 오류가 발생했습니다.", error);
    }

    return jsonOk<SearchResponse>({
      transactions: ((data ?? []) as TransactionLookupRow[]).map(toCalendarTransaction),
      supabaseConfigured: true,
    });
  }

  // `*`는 한 글자 와일드카드로 보냈으므로 실제로 검색어가 들어 있는 메모만 남긴다.
  const matched: TransactionLookupRow[] = [];
  const seenIds = new Set<string>();

  for (let page = 0; page < wildcardMaxPages && matched.length < searchLimit; page += 1) {
    const offset = page * wildcardPageSize;
    const { data, error } = await searchQuery().range(offset, offset + wildcardPageSize - 1);

    if (error) {
      return internalServerError("검색 중 오류가 발생했습니다.", error);
    }

    const rows = (data ?? []) as TransactionLookupRow[];

    for (const row of rows) {
      if (seenIds.has(row.id) || !memoMatchesKeyword(row.memo, memo)) continue;
      seenIds.add(row.id);
      matched.push(row);
      if (matched.length === searchLimit) break;
    }

    if (rows.length < wildcardPageSize) break;
  }

  return jsonOk<SearchResponse>({
    transactions: matched.map(toCalendarTransaction),
    supabaseConfigured: true,
  });
}
