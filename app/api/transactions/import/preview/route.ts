import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  isValidDateRange,
  MAX_TRANSACTION_EXCEL_FILE_SIZE_BYTES,
  parseTransactionsWorkbook,
} from "@/lib/db-excel/transactions";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import type { DbExcelPreviewResponse, DbExcelRowError, DbExcelScope } from "@/types/db-excel";

export async function POST(request: Request) {
  const parsed = await parseImportRequest(request);

  if ("error" in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const arrayBuffer = await parsed.file.arrayBuffer();
  const result = await parseTransactionsWorkbook(arrayBuffer, {
    scope: parsed.scope,
    from: parsed.from,
    to: parsed.to,
  });

  const supabase = getSupabaseAdminClient();
  let existingRowsToReplace = 0;

  if (supabase) {
    const countResult = await countTransactionsToReplace(supabase, parsed.scope, parsed.from, parsed.to);

    if (countResult.error) {
      return NextResponse.json({ error: countResult.error }, { status: 500 });
    }

    existingRowsToReplace = countResult.count;
  }

  return NextResponse.json<DbExcelPreviewResponse>({
    supabaseConfigured: Boolean(supabase),
    scope: parsed.scope,
    from: parsed.from,
    to: parsed.to,
    totalRows: result.totalRows,
    validRows: result.validRows.length,
    errorRows: countErrorRows(result.errors),
    existingRowsToReplace,
    canCommit: Boolean(supabase) && result.errors.length === 0 && result.validRows.length > 0,
    errors: result.errors,
  });
}

type ParsedImportRequest =
  | {
      scope: DbExcelScope;
      from: string | null;
      to: string | null;
      file: File;
      error?: never;
    }
  | {
      error: string;
    };

async function parseImportRequest(request: Request): Promise<ParsedImportRequest> {
  const formData = await request.formData();
  const scope = getFormText(formData, "scope");
  const from = getFormText(formData, "from");
  const to = getFormText(formData, "to");
  const file = formData.get("file");

  if (scope !== "all" && scope !== "range") {
    return {
      error: "업로드 범위를 선택해 주세요.",
    };
  }

  if (scope === "range") {
    if (!from || !to) {
      return {
        error: "특정 기간 업로드에는 시작일과 종료일이 필요합니다.",
      };
    }

    if (!isValidDateRange(from, to)) {
      return {
        error: "시작일과 종료일을 확인해 주세요.",
      };
    }
  }

  if (!(file instanceof File) || file.size === 0) {
    return {
      error: "업로드할 Excel 파일을 선택해 주세요.",
    };
  }

  if (!file.name.toLowerCase().endsWith(".xlsx")) {
    return {
      error: ".xlsx 형식의 Excel 파일만 업로드할 수 있습니다.",
    };
  }

  if (file.size > MAX_TRANSACTION_EXCEL_FILE_SIZE_BYTES) {
    return {
      error: `Excel 파일 크기는 최대 ${formatFileSize(MAX_TRANSACTION_EXCEL_FILE_SIZE_BYTES)}까지 업로드할 수 있습니다.`,
    };
  }

  return {
    scope,
    from: scope === "range" ? from : null,
    to: scope === "range" ? to : null,
    file,
  };
}

async function countTransactionsToReplace(
  supabase: SupabaseClient,
  scope: DbExcelScope,
  from: string | null,
  to: string | null,
) {
  let query = supabase
    .from("transactions")
    .select("id", { count: "exact", head: true })
    .is("user_id", null);

  if (scope === "range" && from && to) {
    query = query.gte("spent_date", from).lte("spent_date", to);
  }

  const { count, error } = await query;

  if (error) {
    return {
      count: 0,
      error: error.message,
    };
  }

  return {
    count: count ?? 0,
    error: null,
  };
}

function getFormText(formData: FormData, key: string) {
  const value = formData.get(key);

  return typeof value === "string" ? value : null;
}

function formatFileSize(bytes: number) {
  return `${Math.round((bytes / 1024 / 1024) * 10) / 10}MB`;
}

function countErrorRows(errors: DbExcelRowError[]) {
  const rowNumbers = new Set(errors.map((error) => error.row).filter((row): row is number => row !== null));
  const globalErrors = errors.filter((error) => error.row === null).length;

  return rowNumbers.size + globalErrors;
}
