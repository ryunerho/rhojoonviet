"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { apiErrorMessage, requestApi } from "@/lib/client/api-request";
import {
  getCachedResponse,
  isCachedResponseFresh,
  setCachedResponse,
} from "@/lib/client/response-cache";
import type { ElectricReadingsResponse } from "@/types/electric";

const LOAD_ERROR_MESSAGE = "전기 데이터를 불러오지 못했습니다.";

// 달을 정하지 않으면 서버가 최근 기록이 있는 달을 돌려준다. 계량기 칸의 최근 수치도 이 응답에서 읽는다.
export const ELECTRIC_LATEST_KEY = "/api/electric-readings";
const CACHE_MAX_AGE_MS = 30_000;

export function getElectricMonthKey(month: string) {
  return `${ELECTRIC_LATEST_KEY}?month=${month}`;
}

type QueryState = { key: string | null; data: ElectricReadingsResponse | null };

/** key 하나(최근 달 또는 특정 달)를 읽는다. key가 null이면 읽지 않는다. */
function useElectricQuery(key: string | null) {
  const requestIdRef = useRef(0);
  const [state, setState] = useState<QueryState>(() => ({
    key,
    data: key ? getCachedResponse<ElectricReadingsResponse>(key)?.data ?? null : null,
  }));
  const [loading, setLoading] = useState(() => Boolean(key && !getCachedResponse(key)));
  const [error, setError] = useState("");

  const load = useCallback(async (signal?: AbortSignal, force = false) => {
    if (!key || signal?.aborted) {
      return;
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    const cached = getCachedResponse<ElectricReadingsResponse>(key);

    if (cached) {
      setState({ key, data: cached.data });
      setLoading(false);
    } else {
      setState({ key, data: null });
      setLoading(true);
    }

    setError("");

    if (!force && cached && isCachedResponseFresh(cached, CACHE_MAX_AGE_MS)) {
      return;
    }

    try {
      // 응답이 없거나 본문을 못 읽어도 브라우저 영어 오류 대신 화면 문구를 쓴다(Task 96).
      const result = await requestApi(key, { cache: "no-store", signal });

      if (result.kind === "noResponse") throw new Error(LOAD_ERROR_MESSAGE);
      if (!result.ok) throw new Error(apiErrorMessage(result.payload, LOAD_ERROR_MESSAGE));

      const payload = result.payload as Partial<ElectricReadingsResponse>;
      // 2xx라도 기록 목록이 없으면 읽지 못한 것으로 본다.
      if (!Array.isArray(payload.readings)) throw new Error(LOAD_ERROR_MESSAGE);

      if (requestId === requestIdRef.current) {
        setCachedResponse(key, payload as ElectricReadingsResponse);
        setState({ key, data: payload as ElectricReadingsResponse });
      }
    } catch (error) {
      if (signal?.aborted || requestId !== requestIdRef.current) {
        return;
      }

      if (!cached) {
        setState({ key, data: null });
      }
      setError(error instanceof Error && error.message ? error.message : LOAD_ERROR_MESSAGE);
    } finally {
      if (!signal?.aborted && requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [key]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => load(controller.signal));

    return () => controller.abort();
  }, [load]);

  const set = useCallback((nextKey: string, nextData: ElectricReadingsResponse) => {
    // 진행 중인 조회의 늦은 응답이 방금 저장한 결과를 덮지 않게 한다.
    requestIdRef.current += 1;
    setCachedResponse(nextKey, nextData);
    setState({ key: nextKey, data: nextData });
    setError("");
    setLoading(false);
  }, []);
  const reload = useCallback(() => load(undefined, true), [load]);

  return {
    // 달을 바꾼 직후에는 이전 달 응답을 보여 주지 않는다.
    data: state.key === key ? state.data : null,
    error,
    loading: key !== null && (loading || state.key !== key),
    reload,
    set,
  };
}

export function useElectricReadings() {
  // null이면 최근 기록이 있는 달을 본다.
  const [month, setMonth] = useState<string | null>(null);
  const latest = useElectricQuery(ELECTRIC_LATEST_KEY);
  const latestMonth = latest.data?.summary.month ?? null;
  const viewingLatest = month === null || month === latestMonth;
  const viewed = useElectricQuery(viewingLatest ? null : getElectricMonthKey(month));
  const current = viewingLatest ? latest : viewed;
  const { reload: reloadLatest, set: setLatest } = latest;
  const { reload: reloadViewed, set: setViewed } = viewed;

  /** 저장·수정·삭제 응답(그 기록의 달)을 보여 주고, 최근 기록도 다시 읽는다. */
  const update = useCallback((nextData: ElectricReadingsResponse) => {
    const nextMonth = nextData.summary.month;
    setCachedResponse(getElectricMonthKey(nextMonth), nextData);

    if (nextMonth === latestMonth) {
      setLatest(ELECTRIC_LATEST_KEY, nextData);
    } else {
      setViewed(getElectricMonthKey(nextMonth), nextData);
    }

    setMonth(nextMonth);
    void reloadLatest();
  }, [latestMonth, reloadLatest, setLatest, setViewed]);

  const reload = useCallback(async () => {
    await Promise.all([reloadLatest(), viewingLatest ? undefined : reloadViewed()]);
  }, [reloadLatest, reloadViewed, viewingLatest]);

  return {
    data: current.data,
    error: current.error,
    loading: current.loading,
    /** 보고 있는 달(YYYY-MM). 최근 달 응답이 오기 전에는 null. */
    month: month ?? latestMonth,
    latestMonth,
    /** 전체에서 가장 최근 계량기 기록(보고 있는 달과 상관없다). */
    latestReading: latest.data?.summary.latestDate && latest.data.summary.latestMeterValue
      ? { readingDate: latest.data.summary.latestDate, meterValue: latest.data.summary.latestMeterValue }
      : null,
    reload,
    setMonth,
    update,
  };
}
