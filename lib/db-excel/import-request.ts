import {
  isValidDateRange,
  MAX_TRANSACTION_EXCEL_FILE_SIZE_BYTES,
} from "@/lib/db-excel/transactions";
import type { DbExcelScope } from "@/types/db-excel";
import { isCurrencyCode } from "@/lib/fx/currency";

export type ParsedTransactionImportRequest =
  | {
      scope: DbExcelScope;
      currency: string;
      from: string | null;
      to: string | null;
      file: File;
      previewToken: string | null;
    }
  | {
      error: string;
    };

export async function parseTransactionImportRequest(request: Request): Promise<ParsedTransactionImportRequest> {
  let formData: FormData;

  try {
    formData = await request.formData();
  } catch {
    // multipart가 아니거나 본문이 깨진 요청은 500이 아니라 400으로 응답한다.
    return { error: "요청 형식을 확인해 주세요." };
  }

  const scope = getFormText(formData, "scope");
  const currency = getFormText(formData, "currency") ?? "VND";
  const from = getFormText(formData, "from");
  const to = getFormText(formData, "to");
  const file = formData.get("file");
  const previewToken = getFormText(formData, "preview_token");

  if (scope !== "all" && scope !== "range") {
    return {
      error: "업로드 범위를 선택해 주세요.",
    };
  }

  if (!isCurrencyCode(currency)) return { error: "대상 통화를 확인해 주세요." };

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
    currency,
    from: scope === "range" ? from : null,
    to: scope === "range" ? to : null,
    file,
    previewToken,
  };
}

function getFormText(formData: FormData, key: string) {
  const value = formData.get(key);

  return typeof value === "string" ? value : null;
}

function formatFileSize(bytes: number) {
  return `${Math.round((bytes / 1024 / 1024) * 10) / 10}MB`;
}
