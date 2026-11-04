"use client";

import { Check, type LucideIcon } from "lucide-react";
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
      className="absolute inset-0 z-50 grid place-items-center bg-slate-950/35 px-8 focus-visible:outline-none"
    >
      <span className="w-full rounded-3xl bg-white px-5 py-7 text-center shadow-2xl ring-1 ring-emerald-100">
        <span
          className={[
            "mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full",
            tone === "danger" ? "bg-red-50 text-red-600" : "bg-[var(--accent-soft)] text-[var(--accent-strong)]",
          ].join(" ")}
        >
          <Icon aria-hidden="true" className="h-8 w-8" strokeWidth={Icon === Check ? 3 : 2.4} />
        </span>
        <span className="block text-xl font-semibold text-slate-950">{title}</span>
        {description && (
          <span className="mt-2 block text-sm font-medium text-slate-500">
            {description}
          </span>
        )}
      </span>
    </button>
  );
}
