import { NextResponse } from "next/server";

import { createTransactionsWorkbookBuffer, isValidDateRange, type TransactionExportRow } from "@/lib/db-excel/transactions";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import type { DbExcelScope } from "@/types/db-excel";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const scope = searchParams.get("scope");
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const parsed = parseScope(scope, from, to);

  if (parsed.error) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return NextResponse.json({ error: "Supabase 환경변수가 설정되지 않았습니다." }, { status: 503 });
  }

  let query = supabase
    .from("transactions")
    .select(
      "spent_date, category, amount_vnd, amount_krw, input_currency, input_amount, vnd_to_krw, exchange_rate_status, memo",
    )
    .is("user_id", null)
    .order("spent_date", { ascending: true })
    .order("created_at", { ascending: true });

  if (parsed.scope === "range") {
    query = query.gte("spent_date", parsed.from).lte("spent_date", parsed.to);
  }

  const { data, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const workbook = await createTransactionsWorkbookBuffer((data ?? []) as TransactionExportRow[]);
  const fileName =
    parsed.scope === "all"
      ? "transactions-all.xlsx"
      : `transactions-${parsed.from}_${parsed.to}.xlsx`;

  return new NextResponse(new Uint8Array(workbook), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}

function parseScope(scope: string | null, from: string | null, to: string | null) {
  if (scope !== "all" && scope !== "range") {
    return {
      error: "다운로드 범위를 선택해 주세요.",
    };
  }

  if (scope === "range") {
    if (!from || !to) {
      return {
        error: "특정 기간 다운로드에는 시작일과 종료일이 필요합니다.",
      };
    }

    if (!isValidDateRange(from, to)) {
      return {
        error: "시작일과 종료일을 확인해 주세요.",
      };
    }

    return {
      scope: "range" as DbExcelScope,
      from,
      to,
    };
  }

  return {
    scope: "all" as DbExcelScope,
    from: null,
    to: null,
  };
}
