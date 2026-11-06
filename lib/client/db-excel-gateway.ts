import { apiErrorMessage, readApiPayload, requestApi, type ApiPayload } from "@/lib/client/api-request";
import type { CalendarTransaction } from "@/types/calendar";
import type { DbExcelCommitResponse, DbExcelPreviewResponse } from "@/types/db-excel";

// 설정 탭의 서버 요청 경로 (Task 93). Excel 다운로드·미리보기·반영, 메모 검색.
// 응답 규칙은 거래·전기 저장(Task 90·92)과 같다. 응답이 없거나 오류 본문을 못 읽으면 한국어 기본 문구.
// Excel 반영은 2xx면 반영된 것으로 보고(본문이 없으면 건수 null), 응답이 없으면 결과를 모른다(unknown).

export const EXCEL_DOWNLOAD_FAILED_MESSAGE = "Excel 다운로드에 실패했습니다.";
export const EXCEL_PREVIEW_FAILED_MESSAGE = "업로드 미리보기에 실패했습니다.";
export const EXCEL_COMMIT_FAILED_MESSAGE = "Excel 업로드 반영에 실패했습니다.";
export const EXCEL_COMMIT_UNKNOWN_MESSAGE = "Excel 반영 결과를 확인하지 못했습니다. 달력에서 반영 여부를 확인해 주세요.";
export const SEARCH_FAILED_MESSAGE = "검색에 실패했습니다.";

export type RequestFailure =
  | { kind: "rejected"; message: string }
  | { kind: "noResponse"; message: string };

export type TransactionSearchResponse = {
  transactions: CalendarTransaction[];
  supabaseConfigured: boolean;
};

export async function downloadTransactionsExcel(params: URLSearchParams): Promise<{ kind: "ok"; blob: Blob } | RequestFailure> {
  let response: Response;

  try {
    response = await fetch(`/api/transactions/export?${params.toString()}`, { cache: "no-store" });
  } catch {
    return { kind: "noResponse", message: EXCEL_DOWNLOAD_FAILED_MESSAGE };
  }

  if (!response.ok) {
    return { kind: "rejected", message: apiErrorMessage(await readApiPayload(response), EXCEL_DOWNLOAD_FAILED_MESSAGE) };
  }

  try {
    return { kind: "ok", blob: await response.blob() };
  } catch {
    // 파일을 받는 도중 끊겼다.
    return { kind: "noResponse", message: EXCEL_DOWNLOAD_FAILED_MESSAGE };
  }
}

function isPreview(payload: ApiPayload): payload is ApiPayload & DbExcelPreviewResponse {
  return typeof payload.canCommit === "boolean" && Array.isArray(payload.errors);
}

/** 미리보기는 저장하지 않으므로 2xx라도 본문을 못 읽으면 실패로 본다(다시 미리보기하면 된다). */
export async function previewTransactionsExcel(formData: FormData): Promise<{ kind: "ok"; preview: DbExcelPreviewResponse } | RequestFailure> {
  const response = await requestApi("/api/transactions/import/preview", { method: "POST", body: formData });

  if (response.kind === "noResponse") return { kind: "noResponse", message: EXCEL_PREVIEW_FAILED_MESSAGE };
  if (!response.ok || !isPreview(response.payload)) {
    return { kind: "rejected", message: apiErrorMessage(response.payload, EXCEL_PREVIEW_FAILED_MESSAGE) };
  }
  return { kind: "ok", preview: response.payload };
}

/** 기간 교체 반영. 2xx면 반영됨(건수를 못 읽으면 result null), 응답이 없으면 unknown. */
export async function commitTransactionsExcel(formData: FormData): Promise<
  | { kind: "ok"; result: DbExcelCommitResponse | null }
  | { kind: "unknown"; message: string }
  | { kind: "rejected"; message: string }
> {
  const response = await requestApi("/api/transactions/import/commit", { method: "POST", body: formData });

  if (response.kind === "noResponse") return { kind: "unknown", message: EXCEL_COMMIT_UNKNOWN_MESSAGE };

  const { payload } = response;

  if (!response.ok) return { kind: "rejected", message: apiErrorMessage(payload, EXCEL_COMMIT_FAILED_MESSAGE) };

  const counted = typeof payload.deletedRows === "number" && typeof payload.insertedRows === "number";
  return { kind: "ok", result: counted ? { deletedRows: payload.deletedRows as number, insertedRows: payload.insertedRows as number } : null };
}

export async function searchTransactionsByMemo(keyword: string): Promise<{ kind: "ok"; result: TransactionSearchResponse } | RequestFailure> {
  const params = new URLSearchParams({ memo: keyword });
  const response = await requestApi(`/api/transactions/search?${params.toString()}`, { cache: "no-store" });

  if (response.kind === "noResponse") return { kind: "noResponse", message: SEARCH_FAILED_MESSAGE };

  const { payload } = response;

  if (!response.ok || !Array.isArray(payload.transactions)) {
    return { kind: "rejected", message: apiErrorMessage(payload, SEARCH_FAILED_MESSAGE) };
  }
  return {
    kind: "ok",
    result: { transactions: payload.transactions as CalendarTransaction[], supabaseConfigured: payload.supabaseConfigured === true },
  };
}
