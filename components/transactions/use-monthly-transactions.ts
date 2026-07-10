"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  deleteCachedResponses,
  getCachedResponse,
  isCachedResponseFresh,
  setCachedResponse,
} from "@/lib/client/response-cache";
import type { CalendarTransaction } from "@/types/calendar";

type MonthlyTransactionsResponse = {
  transactions: CalendarTransaction[];
  supabaseConfigured: boolean;
};

type UseMonthlyTransactionsOptions = {
  errorMessage: string;
  url: string;
};

const CACHE_MAX_AGE_MS = 30_000;
const TRANSACTION_QUERY_PREFIXES = [
  "/api/transactions/calendar",
  "/api/transactions/analytics",
];

export function invalidateMonthlyTransactionsCache() {
  deleteCachedResponses((key) => TRANSACTION_QUERY_PREFIXES.some((prefix) => key.startsWith(prefix)));
}

export function useMonthlyTransactions({ errorMessage, url }: UseMonthlyTransactionsOptions) {
  const initialCache = getCachedResponse<MonthlyTransactionsResponse>(url);
  const requestIdRef = useRef(0);
  const [transactions, setTransactions] = useState<CalendarTransaction[]>(initialCache?.data.transactions ?? []);
  const [dataUrl, setDataUrl] = useState<string | null>(initialCache ? url : null);
  const [loading, setLoading] = useState(!initialCache);
  const [error, setError] = useState("");
  const [supabaseConfigured, setSupabaseConfigured] = useState(initialCache?.data.supabaseConfigured ?? true);

  const load = useCallback(async (signal?: AbortSignal, force = false) => {
    if (signal?.aborted) {
      return;
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    const cached = getCachedResponse<MonthlyTransactionsResponse>(url);

    if (cached) {
      setTransactions(cached.data.transactions);
      setSupabaseConfigured(cached.data.supabaseConfigured);
      setDataUrl(url);
      setLoading(false);
    } else {
      setLoading(true);
    }

    setError("");

    if (!force && cached && isCachedResponseFresh(cached, CACHE_MAX_AGE_MS)) {
      return;
    }

    try {
      const response = await fetch(url, { cache: "no-store", signal });
      const payload = (await response.json()) as MonthlyTransactionsResponse | { error?: string };

      if (!response.ok) {
        throw new Error("error" in payload ? payload.error : errorMessage);
      }

      if (requestId === requestIdRef.current && "transactions" in payload) {
        setCachedResponse(url, payload);
        setTransactions(payload.transactions);
        setSupabaseConfigured(payload.supabaseConfigured);
        setDataUrl(url);
      }
    } catch (error) {
      if (signal?.aborted || requestId !== requestIdRef.current) {
        return;
      }

      if (!cached) {
        setTransactions([]);
        setDataUrl(url);
      }
      setError(error instanceof Error ? error.message : errorMessage);
    } finally {
      if (!signal?.aborted && requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [errorMessage, url]);

  const reload = useCallback(() => load(undefined, true), [load]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => load(controller.signal));

    return () => controller.abort();
  }, [load]);

  const isCurrent = dataUrl === url;

  return {
    error: isCurrent ? error : "",
    loading: loading || !isCurrent,
    reload,
    supabaseConfigured,
    transactions: isCurrent ? transactions : [],
  };
}
