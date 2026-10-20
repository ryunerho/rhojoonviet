"use client";

import { LogOut } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { ActionButton } from "@/components/ui/action-button";
import { deletePersistedEntries } from "@/lib/client/persistent-cache";
import { clearPwaAppShellCache } from "@/lib/pwa/app-cache";

export function LogoutButton() {
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const logoutInProgress = useRef(false);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const errorId = useId();

  useEffect(() => {
    if (error) {
      feedbackRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [error]);

  async function handleLogout() {
    if (logoutInProgress.current) {
      return;
    }

    logoutInProgress.current = true;
    setLoggingOut(true);
    setError(null);

    try {
      const response = await fetch("/api/logout", {
        method: "POST",
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Logout request failed");
      }
    } catch {
      setError("로그아웃을 확인하지 못했습니다. 연결 상태를 확인한 뒤 다시 시도해 주세요.");
      logoutInProgress.current = false;
      setLoggingOut(false);
      return;
    }

    await clearPwaAppShellCache().catch(() => undefined);
    // 로그아웃한 기기에 가계부 조회 결과가 남지 않도록 저장된 캐시도 함께 지운다.
    deletePersistedEntries(() => true);
    window.location.replace("/login");
  }

  return (
    <div ref={feedbackRef} className="scroll-mb-28 space-y-3">
      {error && (
        <p
          id={errorId}
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-xs font-semibold leading-5 text-red-600"
        >
          {error}
        </p>
      )}
      <ActionButton
        type="button"
        variant="muted"
        disabled={loggingOut}
        aria-busy={loggingOut}
        aria-describedby={error ? errorId : undefined}
        onClick={() => void handleLogout()}
      >
        <LogOut className="h-4 w-4" />
        {loggingOut ? "로그아웃 중" : error ? "로그아웃 다시 시도" : "로그아웃"}
      </ActionButton>
    </div>
  );
}
