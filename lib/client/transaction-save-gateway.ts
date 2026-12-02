import { BANK_NOTIFICATION_NOT_PENDING } from "@/lib/bank-notification/pending";
import { apiErrorMessage, jsonRequest, requestApi } from "@/lib/client/api-request";
import {
  applyTransactionToCache,
  invalidateMemoSuggestionsCache,
  invalidateMonthlyTransactionsCache,
  recordMemoSuggestionInCache,
} from "@/lib/client/transaction-cache";
import type { CurrencyCode } from "@/lib/fx/currency";
import { resolveStoredInputToKrw } from "@/lib/transactions/transaction-record";
import type { CalendarTransaction } from "@/types/calendar";
import type { SpendingCategory, TransactionDraft } from "@/types/transactions";

// 화면에서 거래를 저장·수정·삭제하는 경로 (Task 90).
// 입력 시트·알림 바로 등록·수정 시트가 같은 규칙으로 API를 부르고, 응답을 해석하고, 캐시에 반영한다.
// 화면은 결과 종류만 보고 문구·보관함·목록 처리를 정한다.

export const TRANSACTION_SAVE_FAILED_MESSAGE = "저장에 실패했습니다.";
export const TRANSACTION_EDIT_FAILED_MESSAGE = "수정에 실패했습니다.";
export const TRANSACTION_DELETE_FAILED_MESSAGE = "삭제에 실패했습니다.";
const NOTIFICATION_UNAVAILABLE_FALLBACK_MESSAGE = "이미 처리된 알림입니다.";

export type TransactionWriteResult =
  /** 서버가 2xx로 답했다. 본문을 읽지 못해도 저장된 것으로 본다(다시 저장하면 중복된다). */
  | { kind: "ok"; id: string | null }
  /** 연결된 알림이 이미 등록·무시됐다(409). */
  | { kind: "notificationUnavailable"; message: string }
  /** 서버가 오류로 답했다. 저장되지 않았다. */
  | { kind: "rejected"; message: string }
  /** 응답을 받지 못했다. 저장됐는지 알 수 없다(새 거래는 오프라인 보관함 후보). */
  | { kind: "noResponse"; message: string };

export type TransactionEditInput = {
  spentDate: string;
  category: SpendingCategory;
  amountVnd: string;
  amountKrw: string;
  inputCurrency: CurrencyCode;
  inputAmount: string;
  memo: string | null;
};

async function writeTransaction(url: string, init: RequestInit, failedMessage: string): Promise<TransactionWriteResult> {
  const response = await requestApi(url, init);

  if (response.kind === "noResponse") return { kind: "noResponse", message: failedMessage };

  const { payload } = response;

  if (!response.ok) {
    if (payload.code === BANK_NOTIFICATION_NOT_PENDING) {
      return { kind: "notificationUnavailable", message: apiErrorMessage(payload, NOTIFICATION_UNAVAILABLE_FALLBACK_MESSAGE) };
    }

    return { kind: "rejected", message: apiErrorMessage(payload, failedMessage) };
  }

  const transaction = payload.transaction as { id?: unknown } | undefined;
  return { kind: "ok", id: typeof transaction?.id === "string" && transaction.id ? transaction.id : null };
}

/** 새 거래 저장. 저장되면 캐시에 반영하고, 결과의 id는 캐시에 넣은 id다(없으면 null, 캐시는 비운다). */
export async function saveNewTransaction(draft: TransactionDraft): Promise<TransactionWriteResult> {
  const result = await writeTransaction("/api/transactions", jsonRequest("POST", draft), TRANSACTION_SAVE_FAILED_MESSAGE);

  if (result.kind !== "ok") return result;

  const id = result.id ?? draft.clientTransactionId ?? null;

  if (id) {
    applyTransactionToCache({
      id,
      spentDate: draft.spentDate,
      category: draft.category,
      amountVnd: draft.amountVnd,
      amountKrw: draft.amountKrw,
      inputCurrency: draft.inputCurrency,
      inputAmount: draft.inputAmount,
      inputToKrw: draft.inputToKrw,
      vndToKrw: draft.vndToKrw,
      memo: draft.memo ?? null,
    });
    recordMemoSuggestionInCache(draft.memo, draft.spentDate, draft.category);
  } else {
    invalidateMonthlyTransactionsCache();
  }

  return { kind: "ok", id };
}

/** 거래 수정. 환율은 보내지 않는다(서버가 저장된 환율을 쓴다). 저장되면 캐시를 DB와 같게 맞춘다. */
export async function saveTransactionEdit(
  transaction: CalendarTransaction,
  edit: TransactionEditInput,
): Promise<TransactionWriteResult> {
  const result = await writeTransaction(
    `/api/transactions/${transaction.id}`,
    jsonRequest("PATCH", edit),
    TRANSACTION_EDIT_FAILED_MESSAGE,
  );

  if (result.kind !== "ok") return result;

  if (edit.spentDate.slice(0, 7) !== transaction.spentDate.slice(0, 7)) {
    // 월이 바뀌면 이전 월 캐시에서 지워야 하므로 통째로 무효화한다.
    invalidateMonthlyTransactionsCache();
  } else {
    applyTransactionToCache({
      id: result.id ?? transaction.id,
      ...edit,
      // 수정 API가 저장하는 값과 같다(옛 VND·KRW 거래는 대체값). 다시 불러오기 전에도 캐시와 DB가 맞는다.
      inputToKrw: resolveStoredInputToKrw({
        inputCurrency: transaction.inputCurrency,
        inputToKrw: transaction.inputToKrw,
        vndToKrw: transaction.vndToKrw,
      }),
      vndToKrw: transaction.vndToKrw,
    });
    const prevMemo = (transaction.memo ?? "").trim();
    const nextMemo = (edit.memo ?? "").trim();
    const memoChanged = prevMemo !== nextMemo;
    const categoryChangedWithMemo = transaction.category !== edit.category && Boolean(nextMemo);
    if (memoChanged || categoryChangedWithMemo) {
      // 메모나(메모가 있는 거래의) 카테고리가 바뀌면 추천 목록·대표 카테고리가 달라질 수 있으므로 캐시를 비운다.
      invalidateMemoSuggestionsCache();
    }
  }

  return { kind: "ok", id: result.id ?? transaction.id };
}

/** 거래 삭제. 삭제되면 달력·분석 캐시를 비운다. */
export async function deleteTransaction(transaction: CalendarTransaction): Promise<TransactionWriteResult> {
  const result = await writeTransaction(
    `/api/transactions/${transaction.id}`,
    { method: "DELETE" },
    TRANSACTION_DELETE_FAILED_MESSAGE,
  );

  if (result.kind === "ok") invalidateMonthlyTransactionsCache();

  return result;
}
