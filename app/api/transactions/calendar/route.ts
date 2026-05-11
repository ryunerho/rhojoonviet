import { NextResponse } from "next/server";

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
  vnd_to_krw: string | number;
  exchange_rate_status: CalendarTransaction["exchangeRateStatus"];
  memo: string | null;
  created_at: string;
  updated_at: string;
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const month = searchParams.get("month");

  if (!month || !isMonthValue(month)) {
    return NextResponse.json({ error: "조회할 월을 YYYY-MM 형식으로 입력해 주세요." }, { status: 400 });
  }

  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return NextResponse.json<CalendarMonthResponse>({
      transactions: [],
      monthTotalVnd: "0",
      monthTotalKrw: "0",
      supabaseConfigured: false,
    });
  }

  const range = getMonthRange(month);
  const { data, error } = await supabase
    .from("transactions")
    .select(
      "id, spent_date, category, amount_vnd, amount_krw, input_currency, input_amount, vnd_to_krw, exchange_rate_status, memo, created_at, updated_at",
    )
    .is("user_id", null)
    .gte("spent_date", range.start)
    .lt("spent_date", range.end)
    .order("spent_date", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const transactions = ((data ?? []) as TransactionRow[]).map(mapTransactionRow);
  const monthTotalVnd = sumAmount(transactions.map((transaction) => transaction.amountVnd));
  const monthTotalKrw = sumAmount(transactions.map((transaction) => transaction.amountKrw));

  return NextResponse.json<CalendarMonthResponse>({
    transactions,
    monthTotalVnd,
    monthTotalKrw,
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

function sumAmount(values: string[]) {
  return values.reduce((total, value) => total + (/^\d+$/.test(value) ? BigInt(value) : BigInt(0)), BigInt(0)).toString();
}
