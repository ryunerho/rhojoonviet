import type { SupabaseClient } from "@supabase/supabase-js";
import type { CalendarTransaction } from "@/types/calendar";

// 거래 조회(달력·분석·메모 검색) 공통: 조회 열, DB 행 타입, 행 → CalendarTransaction 변환, 기간 전체 페이지 읽기.
// 저장·수정 응답 열은 transaction-record.ts의 TRANSACTION_RECORD_SELECT, Excel 다운로드 열은 export route가 따로 가진다.

/** 달력·분석·검색 응답에 쓰는 열. TRANSACTION_RECORD_SELECT에서 exchange_rate_status·created_at·updated_at을 뺀 것. */
export const TRANSACTION_LOOKUP_SELECT =
  "id, spent_date, category, amount_vnd, amount_krw, input_currency, input_amount, input_to_krw, vnd_to_krw, memo";

/** TRANSACTION_LOOKUP_SELECT로 읽은 transactions 한 행. */
export type TransactionLookupRow = {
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

export function toCalendarTransaction(row: TransactionLookupRow): CalendarTransaction {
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

const PAGE_SIZE = 1000;

/** spent_date 기간. 시작일은 포함, 끝은 lt(미포함) 또는 lte(포함) 중 하나. */
export type SpentDateRange = { gte: string; lt: string } | { gte: string; lte: string };

/** 정렬·페이지 지정 전의 Supabase 거래 조회. readAllTransactionPages가 정렬과 range를 붙인다. */
type PageableQuery = {
  order(column: string, options: { ascending: boolean }): PageableQuery;
  range(from: number, to: number): PromiseLike<{ data: unknown; error: unknown; count: number | null }>;
};

/**
 * 조건에 맞는 거래를 모두 읽는다. Supabase는 한 요청에 최대 1000행만 주므로 페이지로 나눠 읽고,
 * exact count가 페이지마다 같은지, 빠진 페이지·중복/빈 ID가 없는지 확인한다. 하나라도 어긋나면 일부 데이터 대신 오류를 던진다.
 * buildQuery는 select(..., { count: "exact" })와 필터까지 붙인 새 쿼리를 매번 돌려준다.
 * 정렬: spent_date → created_at → id 오름차순(id로 페이지 사이 순서를 고정).
 * label은 오류 메시지 앞머리다(예: "Transaction", "Transaction export").
 */
export async function readAllTransactionPages<Row extends { id: string }>(
  buildQuery: () => PageableQuery,
  label = "Transaction",
): Promise<Row[]> {
  const rows: Row[] = [];
  const ids = new Set<string>();
  let expectedCount: number | null = null;

  do {
    const { data, error, count } = await buildQuery()
      .order("spent_date", { ascending: true })
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(rows.length, rows.length + PAGE_SIZE - 1);

    if (error) {
      throw error;
    }

    if (count === null || !Number.isSafeInteger(count) || count < 0 || !Array.isArray(data)) {
      throw new Error(`${label} row count could not be verified.`);
    }

    expectedCount ??= count;

    if (count !== expectedCount || data.length > PAGE_SIZE || rows.length + data.length > expectedCount
      || (data.length === 0 && rows.length < expectedCount)) {
      throw new Error(`${label} row count changed or a page is missing.`);
    }

    for (const row of data as Row[]) {
      if (typeof row.id !== "string" || !row.id || ids.has(row.id)) {
        throw new Error(`${label} rows contain a missing or duplicate ID.`);
      }

      ids.add(row.id);
      rows.push(row);
    }
    // 남은 행이 있어도 서버가 PAGE_SIZE보다 적게 줄 수 있으므로 expectedCount까지 계속 읽는다.
  } while (rows.length < expectedCount);

  return rows;
}

/** 기간 안의 거래를 모두 읽는다(달력·분석). */
export function readTransactionLookupRows(supabase: SupabaseClient, range: SpentDateRange) {
  return readAllTransactionPages<TransactionLookupRow>(() => {
    const query = supabase
      .from("transactions")
      .select(TRANSACTION_LOOKUP_SELECT, { count: "exact" })
      .is("user_id", null)
      .gte("spent_date", range.gte);

    return "lt" in range ? query.lt("spent_date", range.lt) : query.lte("spent_date", range.lte);
  });
}
