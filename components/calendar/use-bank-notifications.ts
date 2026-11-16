"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  BANK_NOTIFICATION_NOT_PENDING,
  type PendingBankNotification,
  type PendingBankNotificationsResponse,
} from "@/lib/bank-notification/pending";
import { apiErrorMessage, jsonRequest, requestApi } from "@/lib/client/api-request";

// 달력 탭 "분류 대기" 목록 (Task 49).
// 알림은 앱 밖(단축어)에서 들어오므로 캐시하지 않고 화면을 열 때·앱으로 돌아올 때마다 새로 읽는다.

export type DismissBankNotificationResult = "dismissed" | "unavailable";

export function useBankNotifications() {
  const [notifications, setNotifications] = useState<PendingBankNotification[]>([]);
  const [error, setError] = useState("");
  const requestIdRef = useRef(0);

  const reload = useCallback(async () => {
    const requestId = ++requestIdRef.current;

    const result = await requestApi("/api/bank-notifications", { cache: "no-store" });

    if (requestId !== requestIdRef.current) return;

    // 로그인 만료는 달력 조회가 처리한다. 여기서는 목록만 비운다.
    if (result.kind === "response" && result.status === 401) {
      setNotifications([]);
      setError("");
      return;
    }

    const payload = result.kind === "response" && result.ok ? result.payload as Partial<PendingBankNotificationsResponse> : null;

    // 오프라인·서버 오류·2xx인데 목록이 없는 응답(Task 96): 이미 보이는 목록은 그대로 둔다.
    if (!payload || !Array.isArray(payload.notifications)) {
      setError("분류 대기 알림을 불러오지 못했습니다.");
      return;
    }

    setNotifications(payload.notifications);
    setError("");
  }, []);

  useEffect(() => {
    // 마운트 직후 첫 조회. 응답이 오면 상태를 바꾸므로 비동기로 시작한다.
    const timer = window.setTimeout(() => void reload(), 0);

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") void reload();
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      // 언마운트(탭 숨김) 뒤 늦게 온 응답은 버린다.
      requestIdRef.current += 1;
    };
  }, [reload]);

  /** 목록에서 바로 뺀다(저장·무시 성공 직후). 이후 reload로 서버 상태와 맞춘다. */
  const remove = useCallback((id: string) => {
    requestIdRef.current += 1;
    setNotifications((current) => current.filter((item) => item.id !== id));
  }, []);

  const dismiss = useCallback(async (id: string): Promise<DismissBankNotificationResult> => {
    const result = await requestApi(`/api/bank-notifications/${id}`, jsonRequest("PATCH", { status: "dismissed" }));

    // 응답이 없으면 브라우저 영어 오류 대신 화면 문구를 쓴다.
    if (result.kind === "noResponse") {
      throw new Error("알림을 처리하지 못했습니다. 연결을 확인해 주세요.");
    }

    if (result.status === 409 && result.payload.code === BANK_NOTIFICATION_NOT_PENDING) {
      return "unavailable";
    }

    if (!result.ok) {
      throw new Error(apiErrorMessage(result.payload, "알림을 처리하지 못했습니다."));
    }

    return "dismissed";
  }, []);

  return { dismiss, error, notifications, reload, remove };
}
