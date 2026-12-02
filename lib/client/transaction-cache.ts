import { deletePersistedEntries, readPersistedEntry, updatePersistedEntries } from "@/lib/client/persistent-cache";
import { deleteCachedResponses, getCachedResponse, updateCachedResponses } from "@/lib/client/response-cache";
import { recordMemoSuggestion, type MemoSuggestion, type MemoSuggestionsResponse } from "@/lib/transactions/memo-autocomplete";
import type { CalendarTransaction } from "@/types/calendar";
import type { SpendingCategory } from "@/types/transactions";

const CALENDAR_QUERY_PREFIX = "/api/transactions/calendar";
const ANALYTICS_QUERY_PREFIX = "/api/transactions/analytics";
export const MEMO_SUGGESTIONS_QUERY_KEY = "/api/transactions/memo-suggestions";

type MonthlyCachePayload = { transactions?: CalendarTransaction[] };

export function invalidateMonthlyTransactionsCache() {
  deleteCachedResponses((key) => isTransactionQuery(key));
  deletePersistedEntries((key) => isTransactionQuery(key));
}

export function invalidateMemoSuggestionsCache() {
  deleteCachedResponses((key) => key === MEMO_SUGGESTIONS_QUERY_KEY);
  deletePersistedEntries((key) => key === MEMO_SUGGESTIONS_QUERY_KEY);
}

function findCachedMemoSuggestion(trimmedMemo: string): MemoSuggestion | undefined {
  const key = trimmedMemo.toLowerCase();
  const cached = getCachedResponse<MemoSuggestionsResponse>(MEMO_SUGGESTIONS_QUERY_KEY)
    ?? readPersistedEntry<MemoSuggestionsResponse>(MEMO_SUGGESTIONS_QUERY_KEY);
  const suggestions = cached?.data.suggestions;

  if (!Array.isArray(suggestions)) {
    return undefined;
  }

  return suggestions.find((item) => item.memo.toLowerCase() === key);
}

// 새 거래 저장 직후 새 메모를 추천 캐시에 먼저 반영해, 재조회 전에도 다음 입력에서 바로 추천되게 한다.
export function recordMemoSuggestionInCache(
  memo: string | null | undefined,
  spentDate: string,
  category?: SpendingCategory,
) {
  const trimmed = memo?.trim() ?? "";
  if (!trimmed) {
    return;
  }

  const existing = findCachedMemoSuggestion(trimmed);
  if (existing?.category && category && existing.category !== category) {
    // 기존 대표 카테고리와 다른 카테고리로 저장되면 최빈도·동률 최신 순위가 바뀔 수 있어 캐시를 비운다.
    invalidateMemoSuggestionsCache();
    return;
  }

  const matchesMemoSuggestions = (key: string) => key === MEMO_SUGGESTIONS_QUERY_KEY;
  const updatePayload = (data: MemoSuggestionsResponse | undefined) => {
    if (!Array.isArray(data?.suggestions)) {
      return undefined;
    }

    return {
      ...data,
      suggestions: recordMemoSuggestion(data.suggestions, trimmed, spentDate, category),
    };
  };

  updateCachedResponses<MemoSuggestionsResponse>(matchesMemoSuggestions, updatePayload);
  updatePersistedEntries<MemoSuggestionsResponse>(matchesMemoSuggestions, updatePayload);
}

// 저장·수정 직후 서버 응답을 캐시에 먼저 반영해, 재조회 응답을 기다리지 않고 화면을 갱신한다.
export function applyTransactionToCache(transaction: CalendarTransaction) {
  const month = transaction.spentDate.slice(0, 7);
  const matchesMonth = (key: string) => key.startsWith(CALENDAR_QUERY_PREFIX) && key.includes(`month=${month}`);

  updateCachedResponses<MonthlyCachePayload>(matchesMonth, (data) => mergeTransaction(data, transaction));
  updatePersistedEntries<MonthlyCachePayload>(matchesMonth, (data) => mergeTransaction(data, transaction));

  // 분석 응답은 집계가 포함되어 있어 통째로 무효화한다.
  deleteCachedResponses((key) => key.startsWith(ANALYTICS_QUERY_PREFIX));
  deletePersistedEntries((key) => key.startsWith(ANALYTICS_QUERY_PREFIX));
}

function mergeTransaction(data: MonthlyCachePayload | undefined, transaction: CalendarTransaction) {
  if (!Array.isArray(data?.transactions)) {
    return undefined;
  }

  const remaining = data.transactions.filter((item) => item.id !== transaction.id);

  return {
    ...data,
    transactions: [...remaining, transaction].sort((left, right) => left.spentDate.localeCompare(right.spentDate)),
  };
}

function isTransactionQuery(key: string) {
  return key.startsWith(CALENDAR_QUERY_PREFIX)
    || key.startsWith(ANALYTICS_QUERY_PREFIX)
    || key === MEMO_SUGGESTIONS_QUERY_KEY;
}
