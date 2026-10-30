"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { useSpendingForm } from "@/components/forms/use-spending-form";
import { ActionButton } from "@/components/ui/action-button";
import { CategoryChips } from "@/components/ui/category-chips";
import { MemoField } from "@/components/ui/memo-field";
import { StatusMessage } from "@/components/ui/status-message";
import { useModalDialogFocus } from "@/components/ui/use-modal-dialog-focus";
import { formatDateLabel } from "@/lib/calendar/date";
import { isDecimalCaretToken, preserveFormattedNumberCaret } from "@/lib/input/caret";
import { focusMemoOnTab } from "@/lib/input/memo-navigation";

type CalendarQuickAddSheetProps = {
  // false면 열릴 때 금액 칸에 자동 포커스를 주지 않는다(여는 쪽이 탭 처리 안에서 직접 준다).
  autoFocus?: boolean;
  initialDate: string;
  onClose: () => void;
  onQueued: (date: string) => Promise<void> | void;
  onSaved: (date: string) => Promise<void> | void;
};

export function CalendarQuickAddSheet({
  autoFocus = true,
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
    formattedInput,
    handleCategoryChange,
    handleInputChange,
    handleSpentDateChange,
    handleSubmit,
    memo,
    offlineMode,
    ratePending,
    rateStatus,
    saveState,
    selectedCurrency,
    saving,
    setMemo,
    spentDate,
  } = useSpendingForm({
    initialSpentDate: initialDate,
    onQueued,
    onSaved,
    showSavedPopupOnSuccess: false,
  });
  // 시트를 열면 바로 금액을 입력할 수 있게 금액 칸에 포커스를 둔다.
  const { dialogRef, initialFocusRef } = useModalDialogFocus<HTMLInputElement>({
    autoFocus,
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
              {formatDateLabel(initialDate)}
            </h2>
          </div>
          <button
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
                <span className="mb-1 block text-xs font-medium text-slate-500">{selectedCurrency}</span>
                <input
                  ref={initialFocusRef}
                  data-quick-add-amount
                  inputMode="decimal"
                  value={formattedInput}
                  aria-invalid={Boolean(errors.amount)}
                  aria-describedby={errors.amount ? `${fieldId}-amount-error` : undefined}
                  disabled={saving}
                  onKeyDown={(event) => focusMemoOnTab(event, memoRef.current)}
                  onChange={(event) => {
                    preserveFormattedNumberCaret(event.currentTarget, isDecimalCaretToken);
                    handleInputChange(event.currentTarget.value);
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
                  disabled
                  readOnly
                  onKeyDown={(event) => focusMemoOnTab(event, memoRef.current)}
                  className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-950 outline-none focus:border-[var(--accent)] disabled:bg-slate-100 disabled:text-slate-500"
                  placeholder="0"
                />
              </label>
            </div>
            {errors.amount && <p id={`${fieldId}-amount-error`} className="text-xs font-medium text-red-600">{errors.amount}</p>}
          </fieldset>

          <CategoryChips value={category} disabled={saving} onChange={handleCategoryChange} />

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

          <MemoField value={memo} onChange={setMemo} submitBlocked={saving} placeholder="선택 입력" textareaRef={memoRef} />

          <div className="flex items-center justify-between gap-3 rounded-md bg-[var(--accent-soft)] px-3 py-2">
            <span className="text-xs font-semibold text-[var(--accent-strong)]">환율 상태</span>
            <span className="text-xs font-semibold text-[var(--accent-strong)]">
              {!offlineMode && displayRate ? `${displayRate} · ` : ""}
              {offlineMode ? "동기화 시 재계산" : ratePending ? "조회 중" : rateStatus}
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
