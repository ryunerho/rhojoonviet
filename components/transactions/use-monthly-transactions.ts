"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { CalendarTransaction } from "@/types/calendar";

type MonthlyTransactionsResponse = {
  transactions: CalendarTransaction[];
  supabaseConfigured: boolean;
};

type UseMonthlyTransactionsOptions = {
  errorMessage: string;
  url: string;
};

export function useMonthlyTransactions({ errorMessage, url }: UseMonthlyTransactionsOptions) {
  const requestIdRef = useRef(0);
  const [transactions, setTransactions] = useState<CalendarTransaction[]>([]);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [supabaseConfigured, setSupabaseConfigured] = useState(true);

  const load = useCallback(async (signal?: AbortSignal) => {
    if (signal?.aborted) {
      return;
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setLoading(true);
    setError("");

    try {
      const response = await fetch(url, { cache: "no-store", signal });
      const payload = (await response.json()) as MonthlyTransactionsResponse | { error?: string };

      if (!response.ok) {
        throw new Error("error" in payload ? payload.error : errorMessage);
      }

      if (requestId === requestIdRef.current && "transactions" in payload) {
        setTransactions(payload.transactions);
        setSupabaseConfigured(payload.supabaseConfigured);
        setDataUrl(url);
      }
    } catch (error) {
      if (signal?.aborted || requestId !== requestIdRef.current) {
        return;
      }

      setTransactions([]);
      setDataUrl(url);
      setError(error instanceof Error ? error.message : errorMessage);
    } finally {
      if (!signal?.aborted && requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [errorMessage, url]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => load(controller.signal));

    return () => controller.abort();
  }, [load]);

  const isCurrent = dataUrl === url;

  return {
    error: isCurrent ? error : "",
    loading: loading || !isCurrent,
    reload: load,
    supabaseConfigured,
    transactions: isCurrent ? transactions : [],
  };
}
