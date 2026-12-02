"use client";

import { LockKeyhole } from "lucide-react";
import { useState } from "react";

import { ActionButton } from "@/components/ui/action-button";
import { StatusMessage } from "@/components/ui/status-message";
import { normalizeLoginNextPath } from "@/lib/auth/login-next";
import { apiErrorMessage, jsonRequest, requestApi } from "@/lib/client/api-request";

export function LoginForm({ configError, nextPath }: { configError: boolean; nextPath: string }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    // 응답이 없거나 본문을 못 읽어도 브라우저 영어 오류 대신 화면 문구를 쓴다.
    const result = await requestApi("/api/login", jsonRequest("POST", { password }));
    setLoading(false);

    if (result.kind === "noResponse") {
      setError("로그인하지 못했습니다. 연결을 확인해 주세요.");
      return;
    }

    if (!result.ok || result.payload.ok !== true) {
      setError(apiErrorMessage(result.payload, "로그인에 실패했습니다."));
      return;
    }

    window.location.assign(normalizeLoginNextPath(nextPath));
  }

  return (
    <main className="min-h-dvh bg-[var(--background)] text-[var(--foreground)] sm:flex sm:items-center sm:justify-center sm:p-6">
      <div className="flex min-h-dvh w-full items-center justify-center px-5 py-8 sm:min-h-[844px] sm:w-[402px] sm:rounded-[2rem] sm:bg-[var(--app-background)] sm:shadow-[var(--shadow)]">
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-sm rounded-2xl bg-[var(--surface)] p-5 shadow-sm ring-1 ring-[var(--border)]"
        >
          <div className="mb-6 flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-strong)]">
              <LockKeyhole className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[var(--accent-strong)]">rhojoonviet</p>
              <h1 className="text-xl font-semibold text-[var(--foreground)]">로그인</h1>
            </div>
          </div>

          <label className="block w-full min-w-0">
            <span className="mb-1 block text-sm font-semibold text-[var(--foreground)]">비밀번호</span>
            <input
              type="password"
              value={password}
              disabled={configError}
              onChange={(event) => {
                setPassword(event.target.value);
                setError("");
              }}
              className="h-12 w-full min-w-0 appearance-none rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-base text-[var(--foreground)] transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
              autoComplete="current-password"
              autoFocus
            />
          </label>

          {(error || configError) && (
            <StatusMessage tone="error" className="mt-3">
              {error || "운영 접근 제어 환경변수를 설정한 뒤 다시 시도해 주세요."}
            </StatusMessage>
          )}

          <ActionButton
            type="submit"
            disabled={configError || loading || !password}
            className="mt-5"
          >
            {loading ? "로그인 중" : "로그인"}
          </ActionButton>
        </form>
      </div>
    </main>
  );
}
