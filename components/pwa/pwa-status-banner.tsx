"use client";

import { CloudOff, RefreshCw } from "lucide-react";

import { usePwa } from "@/components/pwa/pwa-provider";
import { formatDateLabel } from "@/lib/calendar/date";
import { formatCurrencyAmount } from "@/lib/fx/currency";
import type { RejectedOutboxTransaction } from "@/lib/pwa/transaction-outbox";

export function PwaStatusBanner() {
  const {
    discardRejectedTransaction,
    error,
    isOnline,
    pendingCount,
    rejectedTransactions,
    retryPending,
    syncing,
  } = usePwa();

  if (isOnline && pendingCount === 0 && !error && !syncing && rejectedTransactions.length === 0) {
    return null;
  }

  // 저장할 수 없는 항목은 "기다리는" 건수에서 빼고 따로 보여 준다.
  const waitingCount = Math.max(0, pendingCount - rejectedTransactions.length);
  const message = getMessage({ error, isOnline, pendingCount: syncing ? pendingCount : waitingCount, syncing });

  return (
    <div
      role="status"
      data-pull-refresh-busy={syncing}
      className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold leading-5 text-amber-800"
    >
      {message ? (
        <div className="flex items-start gap-2">
          <CloudOff className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1">{message}</span>
          {isOnline && waitingCount > 0 && !syncing ? (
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
      ) : null}
      {rejectedTransactions.length > 0 ? (
        <div data-outbox-rejected className={message ? "mt-2 space-y-2" : "space-y-2"}>
          <p className="text-red-700">
            기기에 보관한 소비 내역 {rejectedTransactions.length}건은 서버가 받지 않아 저장하지 못했습니다.
            내용을 확인해 다시 입력한 뒤 지워 주세요.
          </p>
          {rejectedTransactions.map((entry) => (
            <div
              key={entry.item.clientTransactionId}
              className="flex items-start gap-2 rounded bg-white/70 px-2 py-1.5 font-medium text-slate-700"
            >
              <span className="min-w-0 flex-1 break-words">
                {describeRejected(entry)}
                <span className="block text-red-700">{entry.reason}</span>
              </span>
              <button
                type="button"
                disabled={syncing}
                onClick={() => {
                  if (window.confirm(`이 항목을 기기에서 지울까요? 지우면 되돌릴 수 없습니다.\n\n${describeRejected(entry)}`)) {
                    void discardRejectedTransaction(entry.item.clientTransactionId);
                  }
                }}
                className="h-8 shrink-0 rounded px-2 text-red-700 underline underline-offset-2 disabled:opacity-50"
              >
                지우기
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function describeRejected({ item }: RejectedOutboxTransaction) {
  const amount = formatCurrencyAmount(item.inputAmount, item.inputCurrency);
  return [formatDateLabel(item.spentDate), item.category, amount, item.memo].filter(Boolean).join(" · ");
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

  return error;
}
