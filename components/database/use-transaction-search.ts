"use client";

import { useRef, useState, type FormEvent } from "react";

import type { DatabaseStatus } from "@/components/database/use-transactions-excel";
import { searchTransactionsByMemo } from "@/lib/client/db-excel-gateway";
import type { CurrencyCode } from "@/lib/fx/currency";
import type { CalendarTransaction } from "@/types/calendar";

// 설정 탭 메모 검색 controller (Task 93). 검색어·결과·진행 상태와 늦게 도착한 응답 무시를 맡는다.

const IDLE: DatabaseStatus = { type: "idle", message: "" };

export function useTransactionSearch({ selectedCurrency }: { selectedCurrency: CurrencyCode }) {
  const [currencyForView, setCurrencyForView] = useState(selectedCurrency);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<CalendarTransaction[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchSubmitted, setSearchSubmitted] = useState(false);
  const [searchStatus, setSearchStatus] = useState<DatabaseStatus>(IDLE);
  const [searchInputError, setSearchInputError] = useState(false);
  // 검색창을 비운 뒤 늦게 도착한 이전 검색 응답이 결과를 다시 채우지 않도록 요청 번호를 센다.
  const searchRequestSeq = useRef(0);

  // 통화는 계산 탭에서 바뀐다. 바뀌면 이전 통화 기준의 검색 결과를 비운다.
  if (currencyForView !== selectedCurrency) {
    setCurrencyForView(selectedCurrency);
    setSearchResults([]);
    setSearchSubmitted(false);
  }

  function clearSearch() {
    searchRequestSeq.current += 1;
    setSearchResults([]);
    setSearchSubmitted(false);
    setSearching(false);
    setSearchInputError(false);
    setSearchStatus(IDLE);
  }

  /** 검색 결과를 다시 읽는다. 실패하면 예외(호출한 곳이 문구를 정한다). 그 사이 새 검색·비우기가 있었으면 결과를 버린다. */
  async function refreshSearchResults(keyword = searchQuery.trim()) {
    if (!keyword) {
      clearSearch();
      return;
    }

    const requestSeq = ++searchRequestSeq.current;
    const result = await searchTransactionsByMemo(keyword);
    if (requestSeq !== searchRequestSeq.current) return;
    if (result.kind !== "ok") throw new Error(result.message);
    setSearchResults(result.result.transactions);
    setSearchSubmitted(true);

    if (!result.result.supabaseConfigured) {
      setSearchStatus({ type: "error", message: "Supabase 환경변수가 없어 검색할 수 없습니다." });
    }
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const keyword = searchQuery.trim();
    setSearchSubmitted(false);
    setSearchInputError(false);
    setSearchStatus(IDLE);

    if (!keyword) {
      setSearchInputError(true);
      setSearchResults([]);
      setSearchStatus({ type: "error", message: "검색어를 입력해 주세요." });
      return;
    }

    setSearching(true);
    const requestSeq = searchRequestSeq.current + 1;

    try {
      await refreshSearchResults(keyword);
    } catch (error) {
      if (requestSeq !== searchRequestSeq.current) return;
      setSearchResults([]);
      setSearchStatus({ type: "error", message: error instanceof Error ? error.message : "검색에 실패했습니다." });
    } finally {
      if (requestSeq === searchRequestSeq.current) setSearching(false);
    }
  }

  /** Excel 반영 뒤. 검색 중이던 결과가 있으면 다시 읽고, 실패하면 결과를 비우고 안내한다. */
  async function refreshAfterImport() {
    if (!searchSubmitted || !searchQuery.trim()) return;

    try {
      await refreshSearchResults(searchQuery.trim());
    } catch {
      setSearchResults([]);
      setSearchSubmitted(false);
      setSearchStatus({
        type: "info",
        message: "Excel 반영은 완료되었지만 기존 검색 결과는 초기화했습니다. 다시 검색해 주세요.",
      });
    }
  }

  return {
    searchQuery,
    setSearchQuery,
    searchResults,
    searching,
    searchSubmitted,
    searchStatus,
    setSearchStatus,
    searchInputError,
    setSearchInputError,
    handleSearch,
    clearSearch,
    refreshSearchResults,
    refreshAfterImport,
  };
}
