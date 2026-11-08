"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { TRANSACTIONS_SYNCED_EVENT } from "@/components/pwa/pwa-provider";
import { apiErrorMessage, requestApi } from "@/lib/client/api-request";
import { readPersistedEntry, writePersistedEntry } from "@/lib/client/persistent-cache";
import {
  getCachedResponse,
  isCachedResponseFresh,
  setCachedResponse,
} from "@/lib/client/response-cache";
import { invalidateMonthlyTransactionsCache } from "@/lib/client/transaction-cache";
import type { CalendarTransaction } from "@/types/calendar";

type MonthlyTransactionsResponse = {
  transactions: CalendarTransaction[];
  supabaseConfigured: boolean;
};

type UseMonthlyTransactionsOptions = {
  errorMessage: string;
  url: string;
  requestTimeoutMs?: number;
  retainPreviousData?: boolean;
};

export type MonthlyTransactionsErrorKind = "unauthorized" | "unavailable" | "timeout" | "network" | "request";

const CACHE_MAX_AGE_MS = 30_000;
export { invalidateMonthlyTransactionsCache } from "@/lib/client/transaction-cache";

export function useMonthlyTransactions({ errorMessage, url, requestTimeoutMs, retainPreviousData = false }: UseMonthlyTransactionsOptions) {
  const initialCache = getCachedResponse<MonthlyTransactionsResponse>(url);
  const requestIdRef = useRef(0);
  const [transactions, setTransactions] = useState<CalendarTransaction[]>(initialCache?.data.transactions ?? []);
  const [dataUrl, setDataUrl] = useState<string | null>(initialCache ? url : null);
  const [loading, setLoading] = useState(!initialCache);
  const [error, setError] = useState("");
  const [errorUrl, setErrorUrl] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<MonthlyTransactionsErrorKind | null>(null);
  const [successfulUrl, setSuccessfulUrl] = useState<string | null>(initialCache ? url : null);
  const [fetchingUrl, setFetchingUrl] = useState<string | null>(null);
  const [supabaseConfigured, setSupabaseConfigured] = useState(initialCache?.data.supabaseConfigured ?? true);
  const previousDataRef = useRef(initialCache ? { url, data: initialCache.data } : null);
  const activeRequestRef = useRef<{ url: string; controller: AbortController; promise: Promise<void> } | null>(null);

  const load = useCallback(async (signal?: AbortSignal, force = false, mergePending = false) => {
    if (signal?.aborted) {
      return;
    }

    if (mergePending && activeRequestRef.current?.url === url && !activeRequestRef.current.controller.signal.aborted) {
      return activeRequestRef.current.promise;
    }

    activeRequestRef.current?.controller.abort();

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    // 세션 내 캐시가 없으면 마지막으로 성공한 월 데이터를 먼저 보여주고 네트워크로 갱신한다.
    const cached = getCachedResponse<MonthlyTransactionsResponse>(url)
      ?? readPersistedEntry<MonthlyTransactionsResponse>(url)
      ?? undefined;

    if (cached) {
      setTransactions(cached.data.transactions);
      setSupabaseConfigured(cached.data.supabaseConfigured);
      setDataUrl(url);
      setSuccessfulUrl(url);
      previousDataRef.current = { url, data: cached.data };
      setLoading(false);
    } else {
      setLoading(true);
    }

    setError("");
    setErrorKind(null);
    setErrorUrl(url);

    if (!force && cached && isCachedResponseFresh(cached, CACHE_MAX_AGE_MS)) {
      setFetchingUrl(null);
      activeRequestRef.current = null;
      return;
    }

    const controller = new AbortController();
    const abortRequest = () => controller.abort();
    signal?.addEventListener("abort", abortRequest, { once: true });
    let timedOut = false;
    const timeout = requestTimeoutMs === undefined ? undefined : setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, requestTimeoutMs);
    setFetchingUrl(url);

    const promise = Promise.resolve().then(async () => {
      let failureKind: MonthlyTransactionsErrorKind = "network";
      try {
        // 응답이 없거나 본문을 못 읽어도 브라우저 영어 오류 대신 화면 문구를 쓴다(Task 96).
        const result = await requestApi(url, { cache: "no-store", signal: controller.signal });
        if (controller.signal.aborted || result.kind === "noResponse") throw new Error(errorMessage);
        failureKind = result.status === 401 ? "unauthorized" : result.status === 503 ? "unavailable" : "request";

        if (!result.ok) {
          throw new Error(apiErrorMessage(result.payload, errorMessage));
        }

        const payload = result.payload as Partial<MonthlyTransactionsResponse>;
        if (!Array.isArray(payload.transactions)) throw new Error(errorMessage);
        const data = payload as MonthlyTransactionsResponse;

        if (requestId === requestIdRef.current) {
          setCachedResponse(url, data);
          writePersistedEntry(url, data);
          setTransactions(data.transactions);
          setSupabaseConfigured(data.supabaseConfigured);
          setDataUrl(url);
          setSuccessfulUrl(url);
          previousDataRef.current = { url, data };
        }
      } catch (error) {
        if (signal?.aborted || (controller.signal.aborted && !timedOut) || requestId !== requestIdRef.current) {
          return;
        }

        const previous = previousDataRef.current;
        if (failureKind === "unauthorized" && retainPreviousData) {
          invalidateMonthlyTransactionsCache();
          previousDataRef.current = null;
          setSuccessfulUrl(null);
          setTransactions([]);
          setDataUrl(url);
        } else if (retainPreviousData && previous?.url === url) {
          setTransactions(previous.data.transactions);
          setSupabaseConfigured(previous.data.supabaseConfigured);
          setDataUrl(url);
        } else if (!cached) {
          setTransactions([]);
          setDataUrl(url);
          setSuccessfulUrl(null);
        }
        setError(error instanceof Error ? error.message : errorMessage);
        setErrorKind(timedOut ? "timeout" : failureKind);
        setErrorUrl(url);
      } finally {
        if (timeout !== undefined) clearTimeout(timeout);
        signal?.removeEventListener("abort", abortRequest);
        if (!signal?.aborted && requestId === requestIdRef.current) {
          setLoading(false);
          setFetchingUrl(null);
          activeRequestRef.current = null;
        }
      }
      });
    activeRequestRef.current = { url, controller, promise };
    return promise;
  }, [errorMessage, url, requestTimeoutMs, retainPreviousData]);

  const reload = useCallback(() => load(undefined, true), [load]);
  const retry = useCallback(() => load(undefined, true, true), [load]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => load(controller.signal));

    return () => {
      controller.abort();
      if (activeRequestRef.current?.url === url) {
        activeRequestRef.current.controller.abort();
        activeRequestRef.current = null;
        requestIdRef.current += 1;
      }
    };
  }, [load, url]);

  useEffect(() => {
    const handleSyncedTransactions = () => {
      invalidateMonthlyTransactionsCache();
      void load(undefined, true);
    };

    window.addEventListener(TRANSACTIONS_SYNCED_EVENT, handleSyncedTransactions);
    return () => window.removeEventListener(TRANSACTIONS_SYNCED_EVENT, handleSyncedTransactions);
  }, [load]);

  const isCurrent = dataUrl === url;

  return {
    error: errorUrl === url ? error : "",
    errorKind: errorUrl === url ? errorKind : null,
    hasData: isCurrent && successfulUrl === url,
    refreshing: fetchingUrl === url,
    loading: loading || !isCurrent,
    reload,
    retry,
    supabaseConfigured,
    transactions: isCurrent ? transactions : [],
  };
}
