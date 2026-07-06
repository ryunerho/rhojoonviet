import { badRequest, internalServerError, jsonOk, serviceUnavailable } from "@/lib/api/errors";
import { parseTransactionImportRequest } from "@/lib/db-excel/import-request";
import { parseTransactionsWorkbook } from "@/lib/db-excel/transactions";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import type { DbExcelCommitResponse } from "@/types/db-excel";

type ReplaceTransactionsResult = {
  deleted_count: number;
  inserted_count: number;
};

export async function POST(request: Request) {
  const parsed = await parseTransactionImportRequest(request);

  if ("error" in parsed) {
    return badRequest(parsed.error);
  }

  const arrayBuffer = await parsed.file.arrayBuffer();
  const result = await parseTransactionsWorkbook(arrayBuffer, {
    scope: parsed.scope,
    from: parsed.from,
    to: parsed.to,
  });

  if (result.errors.length > 0) {
    return badRequest("업로드 파일에 오류가 있어 반영할 수 없습니다.", { errors: result.errors });
  }

  if (result.validRows.length === 0) {
    return badRequest("반영할 거래 데이터가 없습니다.");
  }

  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return serviceUnavailable();
  }

  const { data, error } = await supabase.rpc("replace_transactions", {
    p_scope: parsed.scope,
    p_from: parsed.from,
    p_to: parsed.to,
    p_transactions: result.validRows,
  });

  if (error) {
    return internalServerError("Excel 업로드 반영 중 오류가 발생했습니다.", error);
  }

  const replacement = ((data ?? []) as ReplaceTransactionsResult[])[0] ?? {
    deleted_count: 0,
    inserted_count: result.validRows.length,
  };

  return jsonOk<DbExcelCommitResponse>({
    deletedRows: replacement.deleted_count,
    insertedRows: replacement.inserted_count,
  });
}
