"use client";

import type { ReactNode, Ref } from "react";

type ModalCardProps = {
  // 포커스 가두기(useModalDialogFocus)는 각 대화상자가 정하고, ref만 받아서 카드에 붙인다.
  dialogRef: Ref<HTMLDivElement>;
  role: "dialog" | "alertdialog";
  labelledBy: string;
  describedBy?: string;
  /** 카드 테두리 색 (예: "ring-1 ring-red-100"). 없으면 테두리를 그리지 않는다. */
  ringClassName?: string;
  children: ReactNode;
};

// 화면 가운데에 뜨는 확인창·입력창의 겉모양(오버레이와 상승 표면 카드)이다. 안쪽 내용은 각 대화상자가 그린다.
export function ModalCard({ dialogRef, role, labelledBy, describedBy, ringClassName, children }: ModalCardProps) {
  return (
    <div data-app-overlay className="absolute inset-0 z-50 grid place-items-center bg-[var(--overlay)] px-6">
      <div
        ref={dialogRef}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        className={`max-h-[90%] w-full overflow-y-auto rounded-3xl bg-[var(--surface-elevated)] p-5 text-[var(--foreground)] shadow-2xl${ringClassName ? ` ${ringClassName}` : ""}`}
      >
        {children}
      </div>
    </div>
  );
}
