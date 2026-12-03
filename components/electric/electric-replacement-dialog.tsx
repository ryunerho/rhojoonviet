"use client";

import { Gauge } from "lucide-react";

import { ActionButton } from "@/components/ui/action-button";
import { ModalCard } from "@/components/ui/modal-card";
import { StatusMessage } from "@/components/ui/status-message";
import { useModalDialogFocus } from "@/components/ui/use-modal-dialog-focus";

type ElectricReplacementDialogProps = {
  readingDate: string;
  previousValue: string;
  nextValue: string;
  saving: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: () => void;
};

export function ElectricReplacementDialog({
  readingDate,
  previousValue,
  nextValue,
  saving,
  error,
  onCancel,
  onConfirm,
}: ElectricReplacementDialogProps) {
  const { dialogRef, initialFocusRef } = useModalDialogFocus({
    closeDisabled: saving,
    onClose: onCancel,
  });

  return (
    <ModalCard
      dialogRef={dialogRef}
      role="dialog"
      labelledBy="electric-replacement-title"
      describedBy="electric-replacement-description"
      ringClassName="ring-1 ring-[var(--border)]"
    >
      <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-strong)]">
        <Gauge aria-hidden="true" className="h-6 w-6" />
      </div>
      <h2 id="electric-replacement-title" className="text-center text-lg font-semibold text-[var(--foreground)]">
        기존 전기 기록을 수정할까요?
      </h2>
      <p id="electric-replacement-description" className="mt-2 text-center text-sm tabular-nums text-[var(--text-secondary)]">
        {readingDate}에 이미 저장된 전기 기록이 있습니다.<br />새 계량기 수치로 수정할지 확인해 주세요.
      </p>
      <dl className="my-4 grid grid-cols-2 gap-2 rounded-xl bg-[var(--surface-subtle)] p-3 text-center">
        <div className="min-w-0">
          <dt className="text-xs text-[var(--text-muted)]">기존 계량기</dt>
          <dd className="mt-1 break-all text-base font-semibold tabular-nums text-[var(--foreground)]">{previousValue}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-[var(--text-muted)]">새 계량기</dt>
          <dd className="mt-1 break-all text-base font-semibold tabular-nums text-[var(--accent-strong)]">{nextValue}</dd>
        </div>
      </dl>
      {error && <div className="mb-3"><StatusMessage tone="error">{error}</StatusMessage></div>}
      <div className="grid grid-cols-2 gap-2">
        <button
          ref={initialFocusRef}
          type="button"
          disabled={saving}
          onClick={onCancel}
          className="h-11 rounded-md bg-[var(--surface-subtle)] px-3 text-sm font-semibold text-[var(--foreground)] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:text-[var(--text-muted)] disabled:opacity-50"
        >
          취소
        </button>
        <ActionButton
          type="button"
          size="md"
          disabled={saving}
          onClick={onConfirm}
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          {saving ? "저장 중" : "수정 저장"}
        </ActionButton>
      </div>
    </ModalCard>
  );
}
