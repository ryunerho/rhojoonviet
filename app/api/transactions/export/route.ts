import { NextResponse } from "next/server";

import { badRequest, internalServerError, serviceUnavailable } from "@/lib/api/errors";
import { isCurrencyCode } from "@/lib/fx/currency";
import { createTransactionsWorkbookBuffer, isValidDateRange, type TransactionExportRow } from "@/lib/db-excel/transactions";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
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

  if (!supabase) {
    return serviceUnavailable();
  }

  const pageSize = 1000;
  const rows: (TransactionExportRow & { id: string })[] = [];
  const ids = new Set<string>();
  let expectedCount: number | null = null;

  function scopedQuery(head = false) {
    const table = supabase!.from("transactions");
    let query = (head
      ? table.select("id", { count: "exact", head: true })
      : table.select(
        "id, spent_date, category, amount_vnd, amount_krw, input_currency, input_amount, input_to_krw, vnd_to_krw, exchange_rate_status, memo",
        { count: "exact", head: false },
      )).is("user_id", null);

    if (parsed.scope === "range") {
      query = query.gte("spent_date", parsed.from).lte("spent_date", parsed.to);
    }

    query = query.eq("input_currency", currency);

    return query;
  }

  let workbook: Buffer;

  try {
    do {
      const { data, error, count } = await scopedQuery()
        .order("spent_date", { ascending: true })
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(rows.length, rows.length + pageSize - 1);

      if (error) {
        throw error;
      }

      if (count === null || !Number.isSafeInteger(count) || count < 0 || !Array.isArray(data)) {
        throw new Error("Transaction export completeness could not be verified.");
      }

      expectedCount ??= count;

      if (count !== expectedCount || data.length > pageSize || rows.length + data.length > expectedCount
        || (data.length === 0 && rows.length < expectedCount)) {
        throw new Error("Transaction export row count changed or a page is missing.");
      }

      for (const row of data as (TransactionExportRow & { id: string })[]) {
        if (typeof row.id !== "string" || !row.id || ids.has(row.id)) {
          throw new Error("Transaction export contains a missing or duplicate ID.");
        }

        ids.add(row.id);
        rows.push(row);
      }
      // A server can return less than pageSize even when more rows remain.
    } while (rows.length < expectedCount);

    const { count, error } = await scopedQuery(true);

    if (error) {
      throw error;
    }

    // This detects count changes, but separate reads are not a DB snapshot.
    if (count !== expectedCount || rows.length !== expectedCount) {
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
