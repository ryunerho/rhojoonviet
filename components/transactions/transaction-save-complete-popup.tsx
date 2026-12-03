"use client";

import { Check, Trash2, X, type LucideIcon } from "lucide-react";
import { useEffect, useRef } from "react";

const DEFAULT_AUTO_CLOSE_MS = 1_800;

type TransactionSaveCompletePopupProps = {
  title?: string;
  // null이면 설명 줄을 그리지 않는다. 생략하면 기본 문구를 쓴다.
  description?: string | null;
  // 생략하면 체크 아이콘. 삭제 완료는 휴지통 아이콘을 쓴다.
  icon?: LucideIcon;
  // "danger"면 아이콘을 붉은색으로 그린다(삭제 완료).
  tone?: "default" | "danger";
  // 기본 1.8초 뒤 자동으로 닫힌다. null 또는 0 이하이면 자동 닫힘을 끈다.
  autoCloseMs?: number | null;
  onClose: () => void;
};

export type SaveCompleteAction = "saved" | "updated" | "deleted";

// 저장·수정·삭제 완료 배너의 제목·아이콘·색. 설명 문구는 화면마다 달라서 받아서 넣는다.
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
  autoCloseMs = DEFAULT_AUTO_CLOSE_MS,
  onClose,
}: TransactionSaveCompletePopupProps) {
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (autoCloseMs === null || autoCloseMs <= 0) {
      return;
    }

    const timer = window.setTimeout(() => {
      onCloseRef.current();
    }, autoCloseMs);

    return () => window.clearTimeout(timer);
  }, [autoCloseMs, title, description]);

  return (
    <div className="pointer-events-none absolute inset-x-3 top-[calc(0.75rem+env(safe-area-inset-top))] z-40 flex justify-center">
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-auto flex w-full items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] py-2 pl-3 pr-1.5 text-left shadow-lg"
      >
        <span
          className={[
            "grid h-9 w-9 shrink-0 place-items-center rounded-full",
            tone === "danger"
              ? "bg-[var(--danger-bg)] text-[var(--danger-fg)]"
              : "bg-[var(--accent-soft)] text-[var(--accent-strong)]",
          ].join(" ")}
        >
          <Icon aria-hidden="true" className="h-5 w-5" strokeWidth={Icon === Check ? 3 : 2.4} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[var(--foreground)]">{title}</p>
          {description && (
            <p className="mt-0.5 text-xs font-medium leading-4 text-[var(--text-secondary)]">
              {description}
            </p>
          )}
        </div>
        <button
          type="button"
          aria-label={`${title} 알림 닫기`}
          onClick={onClose}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[var(--text-secondary)] transition hover:bg-[var(--surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
