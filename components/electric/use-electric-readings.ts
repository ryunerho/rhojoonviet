"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  getCachedResponse,
  isCachedResponseFresh,
  setCachedResponse,
} from "@/lib/client/response-cache";
import type { ElectricReadingsResponse } from "@/types/electric";

const CACHE_KEY = "/api/electric-readings";
const CACHE_MAX_AGE_MS = 30_000;

export function useElectricReadings() {
  const initialCache = getCachedResponse<ElectricReadingsResponse>(CACHE_KEY);
  const requestIdRef = useRef(0);
  const [data, setData] = useState<ElectricReadingsResponse | null>(initialCache?.data ?? null);
  const [loading, setLoading] = useState(!initialCache);
  const [error, setError] = useState("");

  const load = useCallback(async (signal?: AbortSignal, force = false) => {
    if (signal?.aborted) {
      return;
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    const cached = getCachedResponse<ElectricReadingsResponse>(CACHE_KEY);

    if (cached) {
      setData(cached.data);
      setLoading(false);
    } else {
      setLoading(true);
    }

    setError("");

    if (!force && cached && isCachedResponseFresh(cached, CACHE_MAX_AGE_MS)) {
      return;
    }

    try {
      const response = await fetch(CACHE_KEY, {
        cache: "no-store",
        signal,
      });
      const payload = (await response.json()) as ElectricReadingsResponse | { error?: string };

      if (!response.ok) {
        throw new Error("error" in payload ? payload.error : "전기 데이터를 불러오지 못했습니다.");
      }

      if (requestId === requestIdRef.current && "readings" in payload) {
        setCachedResponse(CACHE_KEY, payload);
        setData(payload);
      }
    } catch (error) {
      if (signal?.aborted || requestId !== requestIdRef.current) {
        return;
      }

      if (!cached) {
        setData(null);
      }
      setError(error instanceof Error ? error.message : "전기 데이터를 불러오지 못했습니다.");
    } finally {
      if (!signal?.aborted && requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => load(controller.signal));

    return () => controller.abort();
  }, [load]);

  const update = useCallback((nextData: ElectricReadingsResponse) => {
    setCachedResponse(CACHE_KEY, nextData);
    setData(nextData);
    setError("");
    setLoading(false);
  }, []);
  const reload = useCallback(() => load(undefined, true), [load]);

  return {
    data,
    error,
    loading,
    reload,
    update,
  };
}
