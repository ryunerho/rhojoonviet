"use client";

import { Check, Trash2, type LucideIcon } from "lucide-react";
import { useEffect, useRef } from "react";

type TransactionSaveCompletePopupProps = {
  title?: string;
  // null이면 설명 줄을 그리지 않는다. 생략하면 기본 문구를 쓴다.
  description?: string | null;
  // 생략하면 체크 아이콘. 삭제 완료는 휴지통 아이콘을 쓴다.
  icon?: LucideIcon;
  // "danger"면 아이콘을 붉은색으로 그린다(삭제 완료).
  tone?: "default" | "danger";
  onClose: () => void;
};

export type SaveCompleteAction = "saved" | "updated" | "deleted";

// 저장·수정·삭제 완료 팝업의 제목·아이콘·색. 설명 문구는 화면마다 달라서 받아서 넣는다.
export function saveCompletePopupProps<A extends SaveCompleteAction>(action: A, descriptions: Record<A, string>) {
  const description = descriptions[action];
  if (action === "deleted") return { title: "삭제 완료", description, icon: Trash2, tone: "danger" as const };
  return { title: action === "updated" ? "수정 완료" : "저장 완료", description };
}

export function TransactionSaveCompletePopup({
  title = "저장 완료",
  description = "소비 내역이 기록되었습니다.",
  icon: Icon = Check,
  tone = "default",
  onClose,
}: TransactionSaveCompletePopupProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    buttonRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <button
      data-app-overlay
      ref={buttonRef}
      type="button"
      aria-label={`${title} 메시지 닫기`}
      onClick={onClose}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === "Escape") {
          event.preventDefault();
          onClose();
        }
      }}
      className="absolute inset-0 z-50 grid place-items-center bg-[var(--overlay)] px-8 focus-visible:outline-none"
    >
      <span className="w-full rounded-3xl bg-[var(--surface-elevated)] px-5 py-7 text-center shadow-2xl ring-1 ring-[var(--border)]">
        <span
          className={[
            "mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full",
            tone === "danger"
              ? "bg-[var(--danger-bg)] text-[var(--danger-fg)]"
              : "bg-[var(--accent-soft)] text-[var(--accent-strong)]",
          ].join(" ")}
        >
          <Icon aria-hidden="true" className="h-8 w-8" strokeWidth={Icon === Check ? 3 : 2.4} />
        </span>
        <span className="block text-xl font-semibold text-[var(--foreground)]">{title}</span>
        {description && (
          <span className="mt-2 block text-sm font-medium text-[var(--text-secondary)]">
            {description}
          </span>
        )}
      </span>
    </button>
  );
}
