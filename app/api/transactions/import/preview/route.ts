import type { SupabaseClient } from "@supabase/supabase-js";

import { badRequest, internalServerError, jsonOk } from "@/lib/api/errors";
import { parseTransactionImportRequest } from "@/lib/db-excel/import-request";
import { createImportPreviewToken, hashImportFile } from "@/lib/db-excel/preview-token";
import { parseTransactionsWorkbook } from "@/lib/db-excel/transactions";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import type { DbExcelPreviewResponse, DbExcelRowError, DbExcelScope } from "@/types/db-excel";

export async function POST(request: Request) {
  const parsed = await parseTransactionImportRequest(request);

  if ("error" in parsed) {
    return badRequest(parsed.error);
  }

  const arrayBuffer = await parsed.file.arrayBuffer();
  const supabase = getSupabaseAdminClient();
  const previewSecret = process.env.APP_SESSION_SECRET?.trim() ?? "";
  // 파일 해석과 교체 대상 건수 조회는 서로 무관하므로 동시에 진행한다.
  const [result, countResult] = await Promise.all([
    parseTransactionsWorkbook(arrayBuffer, {
      scope: parsed.scope,
      from: parsed.from,
      to: parsed.to,
      currency: parsed.currency,
    }),
    supabase
      ? countTransactionsToReplace(supabase, parsed.scope, parsed.from, parsed.to, parsed.currency)
      : { count: 0, error: null },
  ]);

  if (countResult.error) {
    return internalServerError("업로드 미리보기 중 오류가 발생했습니다.", countResult.error);
  }

  const existingRowsToReplace = countResult.count;

  const canCommit = Boolean(supabase)
    && Boolean(previewSecret)
    && result.errors.length === 0
    && result.validRows.length > 0;
  const previewToken = canCommit
    ? createImportPreviewToken({
        scope: parsed.scope,
        currency: parsed.currency,
        from: parsed.from,
        to: parsed.to,
        fileSha256: hashImportFile(arrayBuffer),
        expectedExistingRows: existingRowsToReplace,
      }, previewSecret)
    : null;

  return jsonOk<DbExcelPreviewResponse>({
    supabaseConfigured: Boolean(supabase),
    commitAuthorizationConfigured: Boolean(previewSecret),
    scope: parsed.scope,
    currency: parsed.currency,
    from: parsed.from,
    to: parsed.to,
    totalRows: result.totalRows,
    validRows: result.validRows.length,
    errorRows: countErrorRows(result.errors),
    existingRowsToReplace,
    previewToken,
    canCommit,
    errors: result.errors,
  });
}

async function countTransactionsToReplace(
  supabase: SupabaseClient,
  scope: DbExcelScope,
  from: string | null,
  to: string | null,
  currency: string,
) {
  let query = supabase
    .from("transactions")
    .select("id", { count: "exact", head: true })
    .is("user_id", null);
  query = query.eq("input_currency", currency);

  if (scope === "range" && from && to) {
    query = query.gte("spent_date", from).lte("spent_date", to);
  }

  const { count, error } = await query;

  if (error) {
    return {
      count: 0,
      error,
    };
  }

  return {
    count: count ?? 0,
    error: null,
  };
}

function countErrorRows(errors: DbExcelRowError[]) {
  const rowNumbers = new Set(errors.map((error) => error.row).filter((row): row is number => row !== null));
  const globalErrors = errors.filter((error) => error.row === null).length;

  return rowNumbers.size + globalErrors;
}
