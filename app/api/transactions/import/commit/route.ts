import { badRequest, internalServerError, jsonOk, serviceUnavailable } from "@/lib/api/errors";
import { parseTransactionImportRequest } from "@/lib/db-excel/import-request";
import { hashImportFile, validateImportPreviewToken } from "@/lib/db-excel/preview-token";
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
  const previewSecret = process.env.APP_SESSION_SECRET?.trim() ?? "";

  if (!previewSecret) {
    return serviceUnavailable("Excel 반영 인증 설정이 누락되었습니다.");
  }

  if (!parsed.previewToken) {
    return badRequest("업로드 미리보기를 다시 생성해 주세요.");
  }

  const previewAuthorization = validateImportPreviewToken(parsed.previewToken, {
    scope: parsed.scope,
    currency: parsed.currency,
    from: parsed.from,
    to: parsed.to,
    fileSha256: hashImportFile(arrayBuffer),
  }, previewSecret);

  if (!previewAuthorization) {
    return badRequest("미리보기와 파일 또는 교체 범위가 일치하지 않습니다. 미리보기를 다시 생성해 주세요.");
  }

  const result = await parseTransactionsWorkbook(arrayBuffer, {
    scope: parsed.scope,
    from: parsed.from,
    to: parsed.to,
    currency: parsed.currency,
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
    p_currency: parsed.currency,
    p_transactions: result.validRows,
    p_expected_existing_count: previewAuthorization.expectedExistingRows,
  });

  if (error?.message?.includes("Import target changed after preview")) {
    return badRequest("미리보기 이후 대상 데이터가 변경되었습니다. 미리보기를 다시 생성해 주세요.");
  }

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
