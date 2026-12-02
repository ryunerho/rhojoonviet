"use client";

import { TriangleAlert } from "lucide-react";
import { useId } from "react";

import { ModalCard } from "@/components/ui/modal-card";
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
    <ModalCard
      dialogRef={dialogRef}
      role="alertdialog"
      labelledBy={titleId}
      describedBy={descriptionId}
      ringClassName="ring-1 ring-[var(--border)]"
    >
      <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-[var(--warning-bg)] text-[var(--warning-fg)]">
        <TriangleAlert aria-hidden="true" className="h-6 w-6" />
      </div>
      <h2 id={titleId} className="text-center text-lg font-semibold text-[var(--foreground)]">{title}</h2>
      <p id={descriptionId} className="mt-2 text-center text-sm text-[var(--text-secondary)]">{description}</p>
      <button
        ref={initialFocusRef}
        type="button"
        onClick={onClose}
        className="mt-4 h-11 w-full rounded-md bg-[var(--accent)] px-3 text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
      >
        확인
      </button>
    </ModalCard>
  );
}
