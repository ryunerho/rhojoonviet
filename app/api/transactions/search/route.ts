import { NextResponse } from "next/server";

import { getSupabaseAdminClient } from "@/lib/supabase/server";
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

type SearchResponse = {
  transactions: CalendarTransaction[];
  supabaseConfigured: boolean;
};

const searchLimit = 50;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const memo = searchParams.get("memo")?.trim() ?? "";

  if (!memo) {
    return NextResponse.json({ error: "검색어를 입력해 주세요." }, { status: 400 });
  }

  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return NextResponse.json<SearchResponse>({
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
    .not("memo", "is", null)
    .ilike("memo", `%${memo}%`)
    .order("spent_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(searchLimit);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json<SearchResponse>({
    transactions: ((data ?? []) as TransactionRow[]).map(mapTransactionRow),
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
    vndToKrw: row.vnd_to_krw.toString(),
    exchangeRateStatus: row.exchange_rate_status,
    memo: row.memo,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
