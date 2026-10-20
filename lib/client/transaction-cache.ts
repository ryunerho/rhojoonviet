import { deletePersistedEntries, updatePersistedEntries } from "@/lib/client/persistent-cache";
import { deleteCachedResponses, updateCachedResponses } from "@/lib/client/response-cache";
import type { CalendarTransaction } from "@/types/calendar";

const CALENDAR_QUERY_PREFIX = "/api/transactions/calendar";
const ANALYTICS_QUERY_PREFIX = "/api/transactions/analytics";

type MonthlyCachePayload = { transactions?: CalendarTransaction[] };

export function invalidateMonthlyTransactionsCache() {
  deleteCachedResponses((key) => isTransactionQuery(key));
  deletePersistedEntries((key) => isTransactionQuery(key));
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
  return key.startsWith(CALENDAR_QUERY_PREFIX) || key.startsWith(ANALYTICS_QUERY_PREFIX);
}
