"use client";

import { CloudOff, RefreshCw } from "lucide-react";
import { useState } from "react";

import { usePwa } from "@/components/pwa/pwa-provider";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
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
  const [pendingDiscardId, setPendingDiscardId] = useState<string | null>(null);

  if (isOnline && pendingCount === 0 && !error && !syncing && rejectedTransactions.length === 0) {
    return null;
  }

  // 저장할 수 없는 항목은 "기다리는" 건수에서 빼고 따로 보여 준다.
  const waitingCount = Math.max(0, pendingCount - rejectedTransactions.length);
  const message = getMessage({ error, isOnline, pendingCount: syncing ? pendingCount : waitingCount, syncing });
  const pendingDiscard = pendingDiscardId
    ? rejectedTransactions.find((entry) => entry.item.clientTransactionId === pendingDiscardId) ?? null
    : null;

  return (
    <>
      <div
        role="status"
        data-pull-refresh-busy={syncing}
        className="mb-4 rounded-xl border border-[var(--border)] bg-[var(--warning-bg)] px-3 py-2 text-xs font-semibold leading-5 text-[var(--warning-fg)]"
      >
        {message ? (
          <div className="flex items-center gap-2">
            <CloudOff aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1">{message}</span>
            {isOnline && waitingCount > 0 && !syncing ? (
              <button
                type="button"
                onClick={() => void retryPending()}
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-[var(--warning-fg)] underline underline-offset-2 transition hover:bg-[var(--surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                재시도
              </button>
            ) : null}
          </div>
        ) : null}
        {rejectedTransactions.length > 0 ? (
          <div data-outbox-rejected className={message ? "mt-2 space-y-2" : "space-y-2"}>
            <p className="text-[var(--danger-fg)]">
              기기에 보관한 소비 내역 {rejectedTransactions.length}건은 서버가 받지 않아 저장하지 못했습니다.
              내용을 확인해 다시 입력한 뒤 지워 주세요.
            </p>
            {rejectedTransactions.map((entry) => (
              <div
                key={entry.item.clientTransactionId}
                className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1.5 font-medium text-[var(--foreground)]"
              >
                <span className="min-w-0 flex-1 break-words">
                  {describeRejected(entry)}
                  <span className="block text-[var(--danger-fg)]">{entry.reason}</span>
                </span>
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => setPendingDiscardId(entry.item.clientTransactionId)}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg px-3 text-xs font-semibold text-[var(--danger-fg)] underline underline-offset-2 transition hover:bg-[var(--danger-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-50"
                >
                  지우기
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {pendingDiscard ? (
        <ConfirmDialog
          title="기기에 보관한 항목을 지울까요?"
          description="지우면 되돌릴 수 없습니다. 내용을 확인해 다시 입력한 뒤 지워 주세요."
          details={buildRejectedDetails(pendingDiscard)}
          confirmLabel="지우기"
          onCancel={() => setPendingDiscardId(null)}
          onConfirm={() => {
            const targetId = pendingDiscard.item.clientTransactionId;
            setPendingDiscardId(null);
            void discardRejectedTransaction(targetId);
          }}
        />
      ) : null}
    </>
  );
}

function buildRejectedDetails(entry: RejectedOutboxTransaction): [string, string][] {
  const { item, reason } = entry;
  const amount = formatCurrencyAmount(item.inputAmount, item.inputCurrency);
  return [
    ["소비일자", formatDateLabel(item.spentDate)],
    ["카테고리", item.category],
    ["금액", amount],
    ...(item.memo ? [["메모", item.memo] as [string, string]] : []),
    ["사유", reason],
  ];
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
