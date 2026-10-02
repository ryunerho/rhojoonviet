"use client";

import { ChevronDown, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { useSpendingForm } from "@/components/forms/use-spending-form";
import { ActionButton } from "@/components/ui/action-button";
import { StatusMessage } from "@/components/ui/status-message";
import { useModalDialogFocus } from "@/components/ui/use-modal-dialog-focus";
import { preserveFormattedNumberCaret } from "@/lib/input/caret";
import { focusMemoOnTab } from "@/lib/input/memo-navigation";
import { shouldSubmitMemoOnEnter } from "@/lib/input/memo-submit";
import { SPENDING_CATEGORIES, type SpendingCategory } from "@/types/transactions";

type CalendarQuickAddSheetProps = {
  initialDate: string;
  onClose: () => void;
  onQueued: (date: string) => Promise<void> | void;
  onSaved: (date: string) => Promise<void> | void;
};

export function CalendarQuickAddSheet({
  initialDate,
  onClose,
  onQueued,
  onSaved,
}: CalendarQuickAddSheetProps) {
  const fieldId = useId();
  const memoRef = useRef<HTMLTextAreaElement>(null);
  const [interactionReady, setInteractionReady] = useState(false);
  const {
    activeCurrency,
    canSubmit,
    category,
    displayRate,
    errors,
    formattedKrw,
    formattedVnd,
    handleCategoryChange,
    handleKrwChange,
    handleSpentDateChange,
    handleSubmit,
    handleVndChange,
    memo,
    offlineMode,
    rateStatus,
    saveState,
    saving,
    setMemo,
    spentDate,
  } = useSpendingForm({
    initialSpentDate: initialDate,
    onQueued,
    onSaved,
    showSavedPopupOnSuccess: false,
  });
  const { dialogRef, initialFocusRef } = useModalDialogFocus({
    closeDisabled: saving,
    onClose,
  });

  useEffect(() => {
    const timer = window.setTimeout(() => setInteractionReady(true), 180);
    return () => window.clearTimeout(timer);
  }, []);

  const submitDisabled = !canSubmit || !activeCurrency || !spentDate;

  return (
    <div data-app-overlay className="absolute inset-0 z-40 flex items-end bg-slate-950/35">
      <div
        ref={dialogRef}
        role="dialog"
        data-pull-refresh-busy={saving}
        aria-modal="true"
        aria-labelledby="calendar-quick-add-title"
        className={[
          "scrollbar-hidden max-h-[calc(100%-2rem)] w-full overflow-y-auto rounded-t-2xl bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl",
          interactionReady ? "pointer-events-auto" : "pointer-events-none",
        ].join(" ")}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-[var(--accent-strong)]">소비 입력</p>
            <h2 id="calendar-quick-add-title" className="text-xl font-semibold text-slate-950">
              {initialDate}
            </h2>
          </div>
          <button
            ref={initialFocusRef}
            type="button"
            aria-label="닫기"
            disabled={saving}
            onClick={onClose}
            className="grid h-11 w-11 place-items-center rounded-md bg-slate-100 text-slate-600 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form className="space-y-3" onSubmit={handleSubmit}>
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-slate-600">사용금액</legend>
            <div className="grid grid-cols-2 gap-2">
              <label className="block min-w-0">
                <span className="mb-1 block text-xs font-medium text-slate-500">VND</span>
                <input
                  inputMode="numeric"
                  value={formattedVnd}
                  aria-invalid={Boolean(errors.amount)}
                  aria-describedby={errors.amount ? `${fieldId}-amount-error` : undefined}
                  disabled={activeCurrency === "KRW"}
                  onKeyDown={(event) => focusMemoOnTab(event, memoRef.current)}
                  onChange={(event) => {
                    preserveFormattedNumberCaret(event.currentTarget);
                    handleVndChange(event.currentTarget.value);
                  }}
                  className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-950 outline-none focus:border-[var(--accent)] disabled:bg-slate-100 disabled:text-slate-500"
                  placeholder="0"
                />
              </label>
              <label className="block min-w-0">
                <span className="mb-1 block text-xs font-medium text-slate-500">KRW</span>
                <input
                  inputMode="numeric"
                  value={formattedKrw}
                  aria-invalid={Boolean(errors.amount)}
                  aria-describedby={errors.amount ? `${fieldId}-amount-error` : undefined}
                  disabled={activeCurrency === "VND"}
                  onKeyDown={(event) => focusMemoOnTab(event, memoRef.current)}
                  onChange={(event) => {
                    preserveFormattedNumberCaret(event.currentTarget);
                    handleKrwChange(event.currentTarget.value);
                  }}
                  className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-950 outline-none focus:border-[var(--accent)] disabled:bg-slate-100 disabled:text-slate-500"
                  placeholder="0"
                />
              </label>
            </div>
            {errors.amount && <p id={`${fieldId}-amount-error`} className="text-xs font-medium text-red-600">{errors.amount}</p>}
          </fieldset>

          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-semibold text-slate-600">카테고리</span>
            <div className="relative">
              <select
                value={category}
                onChange={(event) => handleCategoryChange(event.target.value as SpendingCategory)}
                className="h-11 w-full appearance-none rounded-md border border-slate-300 bg-white px-3 pr-9 text-sm text-slate-950 outline-none focus:border-[var(--accent)]"
              >
                {SPENDING_CATEGORIES.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            </div>
          </label>

          <label className="block min-w-0">
            <span id={`${fieldId}-date-label`} className="mb-1 block text-xs font-semibold text-slate-600">소비일자</span>
            <input
              type="date"
              value={spentDate}
              aria-labelledby={`${fieldId}-date-label`}
              aria-invalid={Boolean(errors.spentDate)}
              aria-describedby={errors.spentDate ? `${fieldId}-date-error` : undefined}
              onChange={(event) => handleSpentDateChange(event.target.value)}
              className="h-11 w-full appearance-none rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-950 outline-none focus:border-[var(--accent)]"
            />
            {errors.spentDate && <p id={`${fieldId}-date-error`} className="mt-1 text-xs font-medium text-red-600">{errors.spentDate}</p>}
          </label>

          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-semibold text-slate-600">메모</span>
            <textarea
              ref={memoRef}
              rows={3}
              value={memo}
              onChange={(event) => setMemo(event.target.value)}
              onKeyDown={(event) => {
                if (!shouldSubmitMemoOnEnter({
                  key: event.key,
                  shiftKey: event.shiftKey,
                  isComposing: event.nativeEvent.isComposing,
                  keyCode: event.keyCode,
                })) {
                  return;
                }

                event.preventDefault();

                if (!saving) {
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              className="w-full resize-none appearance-none rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 outline-none focus:border-[var(--accent)]"
              placeholder="선택 입력"
            />
          </label>

          <div className="flex items-center justify-between gap-3 rounded-md bg-[var(--accent-soft)] px-3 py-2">
            <span className="text-xs font-semibold text-[var(--accent-strong)]">환율 상태</span>
            <span className="text-xs font-semibold text-[var(--accent-strong)]">
              {!offlineMode && displayRate ? `${displayRate} · ` : ""}
              {offlineMode ? "동기화 시 재계산" : rateStatus}
            </span>
          </div>

          {saveState.message && (
            <StatusMessage role={saveState.type === "error" ? "alert" : "status"} tone={saveState.type} size="xs">
              {saveState.message}
            </StatusMessage>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <ActionButton type="submit" disabled={submitDisabled} size="md">
              {saving ? "저장 중" : "저장"}
            </ActionButton>
            <ActionButton type="button" disabled={saving} onClick={onClose} size="md" variant="muted">
              취소
            </ActionButton>
          </div>
        </form>
      </div>
    </div>
  );
}
