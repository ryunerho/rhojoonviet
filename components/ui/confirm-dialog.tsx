"use client";

import { Trash2 } from "lucide-react";
import { useId } from "react";

import { ActionButton } from "@/components/ui/action-button";
import { useModalDialogFocus } from "@/components/ui/use-modal-dialog-focus";

type ConfirmDialogProps = {
  title: string;
  /** 생략하면 보조문구 없이 제목과 대상만 보여 준다. */
  description?: string;
  /** 삭제 대상을 보여주는 항목 (예: [["카테고리", "식비"], ["금액", "120,000 VND"]]) */
  details: [label: string, value: string][];
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
};

/** 되돌릴 수 없는 작업 전에 대상을 보여주고 확인받는다. 기본 포커스는 취소 버튼이다. */
export function ConfirmDialog({ title, description, details, confirmLabel, onCancel, onConfirm }: ConfirmDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const detailsId = useId();
  const { dialogRef, initialFocusRef } = useModalDialogFocus({ onClose: onCancel });

  return (
    <div data-app-overlay className="absolute inset-0 z-50 grid place-items-center bg-slate-950/35 px-6">
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : detailsId}
        className="max-h-[90%] w-full overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl ring-1 ring-red-100"
      >
        <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-red-50 text-red-600">
          <Trash2 aria-hidden="true" className="h-6 w-6" />
        </div>
        <h2 id={titleId} className="text-center text-lg font-semibold text-slate-950">{title}</h2>
        {description && <p id={descriptionId} className="mt-2 text-center text-sm text-slate-500">{description}</p>}
        <dl id={detailsId} className={`${description ? "my-4" : "mb-4 mt-3"} space-y-2 rounded-xl bg-slate-50 p-3 text-sm`}>
          {details.map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-3">
              <dt className="shrink-0 text-xs text-slate-500">{label}</dt>
              <dd className="min-w-0 break-all text-right font-semibold text-slate-800">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="grid grid-cols-2 gap-2">
          <button
            ref={initialFocusRef}
            type="button"
            onClick={onCancel}
            className="h-11 rounded-md bg-slate-100 px-3 text-sm font-semibold text-slate-700"
          >
            취소
          </button>
          <ActionButton type="button" size="md" variant="danger" onClick={onConfirm}>
            {confirmLabel}
          </ActionButton>
        </div>
      </div>
    </div>
  );
}
