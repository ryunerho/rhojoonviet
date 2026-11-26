"use client";

import { useCallback, useEffect, useState } from "react";

import { apiErrorMessage, jsonRequest, requestApi } from "@/lib/client/api-request";

export type AccountBalanceState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; configured: boolean; formatted: string | null; balanceVnd: string | null };

export type AccountBalanceAction = "edit" | "deposit" | "withdraw";

const ENDPOINT = "/api/account-balance";

function toReadyState(payload: Record<string, unknown>): AccountBalanceState {
  const balanceVnd = typeof payload.balanceVnd === "string" ? payload.balanceVnd : null;
  const formatted = typeof payload.formatted === "string" ? payload.formatted : null;
  return { status: "ready", configured: payload.configured === true && balanceVnd !== null, formatted, balanceVnd };
}

/** 계산 탭을 열 때마다 서버에서 잔고를 새로 읽는다(캐시 없음: 달력에서 입력한 거래가 바로 반영돼야 한다). */
export function useAccountBalance() {
  const [state, setState] = useState<AccountBalanceState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    void requestApi(ENDPOINT, { cache: "no-store" }).then((result) => {
      if (cancelled) return;
      if (result.kind === "response" && result.ok) {
        setState(toReadyState(result.payload));
      } else {
        setState({ status: "error", message: "잔고를 불러오지 못했습니다." });
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  /** 저장 성공이면 null, 실패면 화면에 보여 줄 문구. */
  const submit = useCallback(async (action: AccountBalanceAction, amountVnd: string): Promise<string | null> => {
    const result = await requestApi(
      ENDPOINT,
      action === "edit"
        ? jsonRequest("PUT", { amountVnd })
        : jsonRequest("POST", { amountVnd, direction: action }),
    );
    if (result.kind === "noResponse") return "서버에 연결하지 못했습니다. 다시 시도해 주세요.";
    if (!result.ok) return apiErrorMessage(result.payload, "저장하지 못했습니다. 다시 시도해 주세요.");
    setState(toReadyState(result.payload));
    return null;
  }, []);

  return { state, submit };
}
