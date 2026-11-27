import { NextResponse } from "next/server";

import { badRequest, internalServerError, serviceUnavailable } from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { isCurrencyCode } from "@/lib/fx/currency";
import { createTransactionsWorkbookBuffer, isValidDateRange, type TransactionExportRow } from "@/lib/db-excel/transactions";
import { readAllTransactionPages } from "@/lib/transactions/transaction-lookup";
import type { DbExcelScope } from "@/types/db-excel";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const scope = searchParams.get("scope");
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const currency = searchParams.get("currency") ?? "VND";
  if (!isCurrencyCode(currency)) return badRequest("다운로드 통화를 확인해 주세요.");
  const parsed = parseScope(scope, from, to);

  if (parsed.error) {
    return badRequest(parsed.error);
  }

  const supabase = getSupabaseAdminClient();

  if (!supabase) return serviceUnavailable();

  const scopedQuery = (head = false) => {
    const table = supabase.from("transactions");
    let query = (head
      ? table.select("id", { count: "exact", head: true })
      : table.select(
        "id, spent_date, category, amount_vnd, amount_krw, input_currency, input_amount, input_to_krw, vnd_to_krw, exchange_rate_status, memo",
        { count: "exact", head: false },
      )).is("user_id", null);

    if (parsed.scope === "range") {
      query = query.gte("spent_date", parsed.from).lte("spent_date", parsed.to);
    }

    return query.eq("input_currency", currency);
  };

  let workbook: Buffer;

  try {
    const rows = await readAllTransactionPages<TransactionExportRow & { id: string }>(() => scopedQuery(), "Transaction export");
    const { count, error } = await scopedQuery(true);

    if (error) {
      throw error;
    }

    // This detects count changes, but separate reads are not a DB snapshot.
    if (count !== rows.length) {
      throw new Error("Transaction export final row count does not match.");
    }

    workbook = await createTransactionsWorkbookBuffer(rows);
  } catch (error) {
    return internalServerError("Excel 다운로드 중 오류가 발생했습니다. 다시 시도해 주세요.", error);
  }
  const fileName =
    parsed.scope === "all"
      ? `transactions-${currency}-all.xlsx`
      : `transactions-${currency}-${parsed.from}_${parsed.to}.xlsx`;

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
