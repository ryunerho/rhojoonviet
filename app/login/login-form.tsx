"use client";

import { LockKeyhole } from "lucide-react";
import { useState } from "react";

export function LoginForm({ configError }: { configError: boolean }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ password }),
      });
      const payload = (await response.json()) as { ok?: boolean; error?: string };

      if (!response.ok || !payload.ok) {
        throw new Error(payload.error ?? "로그인에 실패했습니다.");
      }

      window.location.assign(getSafeNextPath());
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "로그인에 실패했습니다.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-dvh bg-[var(--background)] text-[var(--foreground)] sm:flex sm:items-center sm:justify-center sm:p-6">
      <div className="flex min-h-dvh w-full items-center justify-center px-5 py-8 sm:min-h-[844px] sm:w-[402px] sm:rounded-[2rem] sm:bg-[var(--app-background)] sm:shadow-[var(--shadow)]">
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200"
        >
          <div className="mb-6 flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-strong)]">
              <LockKeyhole className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[var(--accent-strong)]">rhojoonviet</p>
              <h1 className="text-xl font-semibold text-slate-950">로그인</h1>
            </div>
          </div>

          <label className="block w-full min-w-0">
            <span className="mb-1 block text-sm font-semibold text-slate-900">비밀번호</span>
            <input
              type="password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setError("");
              }}
              className="h-12 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-3 text-base text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
              autoComplete="current-password"
              autoFocus
            />
          </label>

          {(error || configError) && (
            <div className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm font-semibold leading-5 text-red-700">
              {error || "APP_SESSION_SECRET 환경변수를 설정한 뒤 다시 시도해 주세요."}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !password}
            className="mt-5 h-12 w-full rounded-md bg-[var(--accent)] px-4 text-base font-semibold text-white transition hover:bg-[var(--accent-strong)] disabled:bg-slate-300 disabled:text-slate-500"
          >
            {loading ? "로그인 중" : "로그인"}
          </button>
        </form>
      </div>
    </main>
  );
}

function getSafeNextPath() {
  const next = new URLSearchParams(window.location.search).get("next");

  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/login")) {
    return "/";
  }

  return next;
}
