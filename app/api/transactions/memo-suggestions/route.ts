import { internalServerError, jsonNoStore } from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import {
  aggregateMemoSuggestions,
  type MemoSuggestionRow,
  type MemoSuggestionsResponse,
} from "@/lib/transactions/memo-autocomplete";
import { readAllTransactionPages } from "@/lib/transactions/transaction-lookup";

export const dynamic = "force-dynamic";

type MemoSuggestionPageRow = MemoSuggestionRow & { id: string };

export async function GET() {
  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return jsonNoStore<MemoSuggestionsResponse>({
      suggestions: [],
      supabaseConfigured: false,
    });
  }

  try {
    // Supabase는 한 요청에 최대 1000행만 주므로 페이지로 나눠 전체 거래 메모를 읽는다.
    const rows = await readAllTransactionPages<MemoSuggestionPageRow>(
      () => supabase
        .from("transactions")
        .select("id, memo, spent_date, category", { count: "exact" })
        .is("user_id", null)
        .not("memo", "is", null),
      "Transaction memo suggestions",
    );

    return jsonNoStore<MemoSuggestionsResponse>({
      suggestions: aggregateMemoSuggestions(rows),
      supabaseConfigured: true,
    });
  } catch (error) {
    return internalServerError("메모 추천 목록을 불러오지 못했습니다.", error);
  }
}
