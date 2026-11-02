"use client";

import { TriangleAlert } from "lucide-react";
import { useId } from "react";

import { useModalDialogFocus } from "@/components/ui/use-modal-dialog-focus";

type NoticeDialogProps = {
  title: string;
  description: string;
  onClose: () => void;
};

/** 사용자가 꼭 봐야 하는 경고를 화면 가운데에 띄운다. 확인 버튼 하나로 닫는다. */
export function NoticeDialog({ title, description, onClose }: NoticeDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const { dialogRef, initialFocusRef } = useModalDialogFocus({ onClose });

  return (
    <div data-app-overlay className="absolute inset-0 z-50 grid place-items-center bg-slate-950/35 px-6">
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="max-h-[90%] w-full overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl ring-1 ring-amber-100"
      >
        <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-amber-50 text-amber-600">
          <TriangleAlert aria-hidden="true" className="h-6 w-6" />
        </div>
        <h2 id={titleId} className="text-center text-lg font-semibold text-slate-950">{title}</h2>
        <p id={descriptionId} className="mt-2 text-center text-sm text-slate-500">{description}</p>
        <button
          ref={initialFocusRef}
          type="button"
          onClick={onClose}
          className="mt-4 h-11 w-full rounded-md bg-[var(--accent)] px-3 text-sm font-semibold text-white hover:bg-[var(--accent-strong)]"
        >
          확인
        </button>
      </div>
    </div>
  );
}
