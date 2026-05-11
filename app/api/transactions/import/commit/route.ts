import { NextResponse } from "next/server";

import {
  isValidDateRange,
  MAX_TRANSACTION_EXCEL_FILE_SIZE_BYTES,
  parseTransactionsWorkbook,
} from "@/lib/db-excel/transactions";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import type { DbExcelCommitResponse, DbExcelScope } from "@/types/db-excel";

type ReplaceTransactionsResult = {
  deleted_count: number;
  inserted_count: number;
};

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

  if (result.errors.length > 0) {
    return NextResponse.json(
      {
        error: "업로드 파일에 오류가 있어 반영할 수 없습니다.",
        errors: result.errors,
      },
      { status: 400 },
    );
  }

  if (result.validRows.length === 0) {
    return NextResponse.json({ error: "반영할 거래 데이터가 없습니다." }, { status: 400 });
  }

  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return NextResponse.json({ error: "Supabase 환경변수가 설정되지 않았습니다." }, { status: 503 });
  }

  const { data, error } = await supabase.rpc("replace_transactions", {
    p_scope: parsed.scope,
    p_from: parsed.from,
    p_to: parsed.to,
    p_transactions: result.validRows,
  });

  if (error) {
    return NextResponse.json(
      {
        error: `DB 반영 중 오류가 발생했습니다. ${error.message}`,
      },
      { status: 500 },
    );
  }

  const replacement = ((data ?? []) as ReplaceTransactionsResult[])[0] ?? {
    deleted_count: 0,
    inserted_count: result.validRows.length,
  };

  return NextResponse.json<DbExcelCommitResponse>({
    deletedRows: replacement.deleted_count,
    insertedRows: replacement.inserted_count,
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

function getFormText(formData: FormData, key: string) {
  const value = formData.get(key);

  return typeof value === "string" ? value : null;
}

function formatFileSize(bytes: number) {
  return `${Math.round((bytes / 1024 / 1024) * 10) / 10}MB`;
}
