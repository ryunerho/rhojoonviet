"use client";

import { useEffect, useState } from "react";

import { requestApi } from "@/lib/client/api-request";
import { readPersistedEntry, writePersistedEntry } from "@/lib/client/persistent-cache";
import { getCachedResponse, isCachedResponseFresh, setCachedResponse } from "@/lib/client/response-cache";
import { invalidateMemoSuggestionsCache, MEMO_SUGGESTIONS_QUERY_KEY } from "@/lib/client/transaction-cache";
import type { MemoSuggestion, MemoSuggestionsResponse } from "@/lib/transactions/memo-autocomplete";

const CACHE_MAX_AGE_MS = 5 * 60_000;

let inFlightRequest: Promise<MemoSuggestion[] | null> | null = null;

function readInitialSuggestions(): MemoSuggestion[] {
  const cached = getCachedResponse<MemoSuggestionsResponse>(MEMO_SUGGESTIONS_QUERY_KEY)
    ?? readPersistedEntry<MemoSuggestionsResponse>(MEMO_SUGGESTIONS_QUERY_KEY);

  return Array.isArray(cached?.data.suggestions) ? cached.data.suggestions : [];
}

function fetchMemoSuggestions(): Promise<MemoSuggestion[] | null> {
  if (inFlightRequest) {
    return inFlightRequest;
  }

  const request = (async () => {
    try {
      const response = await requestApi(MEMO_SUGGESTIONS_QUERY_KEY, { cache: "no-store" });

      if (response.kind === "noResponse") {
        return null;
      }

      if (response.status === 401) {
        invalidateMemoSuggestionsCache();
        return [];
      }

      if (!response.ok || !Array.isArray(response.payload.suggestions)) {
        return null;
      }

      const data: MemoSuggestionsResponse = {
        suggestions: response.payload.suggestions as MemoSuggestion[],
        supabaseConfigured: Boolean(response.payload.supabaseConfigured),
      };

      setCachedResponse(MEMO_SUGGESTIONS_QUERY_KEY, data);
      writePersistedEntry(MEMO_SUGGESTIONS_QUERY_KEY, data);
      return data.suggestions;
    } catch {
      return null;
    }
  })().finally(() => {
    if (inFlightRequest === request) {
      inFlightRequest = null;
    }
  });

  inFlightRequest = request;
  return request;
}

function hasCategoryMetadata(suggestions: MemoSuggestion[]): boolean {
  return suggestions.length === 0 || suggestions.every((item) => Boolean(item.category));
}

/**
 * 소비 입력·수정 시트에서 쓸 고유 메모 추천 목록을 불러온다.
 * 메모리·localStorage 캐시를 먼저 돌려주고, 캐시가 만료되었거나 카테고리 정보가 없는 구버전이면 백그라운드에서 갱신한다.
 * 오프라인·네트워크 오류 시에는 소비 입력을 방해하지 않고 조용히 캐시(또는 빈 목록)를 유지한다.
 */
export function useMemoSuggestions(): MemoSuggestion[] {
  const [suggestions, setSuggestions] = useState<MemoSuggestion[]>(() => readInitialSuggestions());

  useEffect(() => {
    const memoryCached = getCachedResponse<MemoSuggestionsResponse>(MEMO_SUGGESTIONS_QUERY_KEY);

    if (
      memoryCached
      && isCachedResponseFresh(memoryCached, CACHE_MAX_AGE_MS)
      && hasCategoryMetadata(memoryCached.data.suggestions)
    ) {
      return;
    }

    let cancelled = false;

    void fetchMemoSuggestions().then((next) => {
      if (!cancelled && next !== null) {
        setSuggestions(next);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  return suggestions;
}
