import { deleteCachedResponses } from "@/lib/client/response-cache";

const TRANSACTION_QUERY_PREFIXES = [
  "/api/transactions/calendar",
  "/api/transactions/analytics",
];

export function invalidateMonthlyTransactionsCache() {
  deleteCachedResponses((key) => TRANSACTION_QUERY_PREFIXES.some((prefix) => key.startsWith(prefix)));
}
