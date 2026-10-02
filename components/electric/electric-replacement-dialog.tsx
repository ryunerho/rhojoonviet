"use client";

import { Gauge } from "lucide-react";

import { ActionButton } from "@/components/ui/action-button";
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
    <div data-app-overlay className="absolute inset-0 z-50 grid place-items-center bg-slate-950/35 px-6">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="electric-replacement-title"
        aria-describedby="electric-replacement-description"
        className="max-h-[90%] w-full overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl ring-1 ring-emerald-100"
      >
        <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-strong)]">
          <Gauge className="h-6 w-6" />
        </div>
        <h2 id="electric-replacement-title" className="text-center text-lg font-semibold text-slate-950">
          기존 기록을 수정할까요?
        </h2>
        <p id="electric-replacement-description" className="mt-2 text-center text-sm text-slate-500">
          {readingDate}에 기록이 있습니다.<br />새 계량기 수치로 수정할지 확인해 주세요.
        </p>
        <dl className="my-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-center">
          <div className="min-w-0">
            <dt className="text-xs text-slate-500">기존 계량기</dt>
            <dd className="mt-1 break-all text-base font-semibold text-slate-700">{previousValue}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-slate-500">새 계량기</dt>
            <dd className="mt-1 break-all text-base font-semibold text-[var(--accent-strong)]">{nextValue}</dd>
          </div>
        </dl>
        {error && <div className="mb-3"><StatusMessage tone="error">{error}</StatusMessage></div>}
        <div className="grid grid-cols-2 gap-2">
          <button
            ref={initialFocusRef}
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="h-11 rounded-md bg-slate-100 px-3 text-sm font-semibold text-slate-700 disabled:opacity-50"
          >
            취소
          </button>
          <ActionButton type="button" size="md" disabled={saving} onClick={onConfirm}>
            {saving ? "저장 중" : "수정 저장"}
          </ActionButton>
        </div>
      </div>
    </div>
  );
}
