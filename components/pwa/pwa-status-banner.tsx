"use client";

import { CloudOff, RefreshCw } from "lucide-react";

import { usePwa } from "@/components/pwa/pwa-provider";

export function PwaStatusBanner() {
  const { error, isOnline, pendingCount, retryPending, syncing } = usePwa();

  if (isOnline && pendingCount === 0 && !error && !syncing) {
    return null;
  }

  const message = getMessage({ error, isOnline, pendingCount, syncing });

  return (
    <div
      role="status"
      data-pull-refresh-busy={syncing}
      className="mb-4 flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold leading-5 text-amber-800"
    >
      <CloudOff className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="min-w-0 flex-1">{message}</span>
      {isOnline && pendingCount > 0 && !syncing ? (
        <button
          type="button"
          onClick={() => void retryPending()}
          className="inline-flex shrink-0 items-center gap-1 rounded px-1 py-0.5 text-amber-900 underline underline-offset-2"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          재시도
        </button>
      ) : null}
    </div>
  );
}

function getMessage({
  error,
  isOnline,
  pendingCount,
  syncing,
}: {
  error: string | null;
  isOnline: boolean;
  pendingCount: number;
  syncing: boolean;
}) {
  if (syncing) {
    return `소비 내역 ${pendingCount}건을 동기화하고 있습니다.`;
  }

  if (pendingCount > 0) {
    const prefix = `소비 내역 ${pendingCount}건이 동기화를 기다리고 있습니다.`;
    return error ? `${prefix} ${error}` : `${prefix} 연결되면 자동으로 저장됩니다.`;
  }

  if (!isOnline) {
    return "오프라인입니다. 새 소비 내역은 이 기기에 보관되며, 연결 후 환율을 적용해 저장됩니다.";
  }

  return error ?? "오프라인 기능 상태를 확인해 주세요.";
}
