"use client";

import { useEffect, useId, useRef, useState, type SyntheticEvent } from "react";

import { useSpendingForm } from "@/components/forms/use-spending-form";
import { useMemoSuggestions } from "@/components/transactions/use-memo-suggestions";
import { ActionButton } from "@/components/ui/action-button";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { CategoryChips } from "@/components/ui/category-chips";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { MemoField } from "@/components/ui/memo-field";
import { StatusMessage } from "@/components/ui/status-message";
import { useDateFieldSkip } from "@/components/ui/use-date-field-skip";
import { keepFocusedFieldVisible, useKeepFocusedFieldVisible } from "@/components/ui/use-keep-focused-field-visible";
import { useModalDialogFocus } from "@/components/ui/use-modal-dialog-focus";
import { BANK_NOTIFICATION_KIND_LABELS, type PendingBankNotification } from "@/lib/bank-notification/pending";
import { formatDateLabel } from "@/lib/calendar/date";
import { formatCurrencyAmount, sanitizeCurrencyAmount } from "@/lib/fx/currency";
import { isDecimalCaretToken, preserveFormattedNumberCaret } from "@/lib/input/caret";
import { focusMemoOnTab } from "@/lib/input/memo-navigation";
import { hasQuickAddDraft } from "@/lib/transactions/sheet-draft";

type CalendarQuickAddSheetProps = {
  // false면 열릴 때 금액 칸에 자동 포커스를 주지 않는다(여는 쪽이 탭 처리 안에서 직접 준다).
  autoFocus?: boolean;
  initialDate: string;
  /** 분류 대기 알림에서 열 때. 금액(VND)·날짜·메모를 채우고, 저장하면 알림이 등록 처리된다. */
  bankNotification?: PendingBankNotification;
  /** 알림 무시. 실패하면 Error를 던진다(시트에 메시지를 보여준다). */
  onDismissBankNotification?: () => Promise<void>;
  onBankNotificationUnavailable?: (message: string) => Promise<void> | void;
  onClose: () => void;
  onQueued: (date: string) => Promise<void> | void;
  onSaved: (date: string) => Promise<void> | void;
};

export function CalendarQuickAddSheet({
  autoFocus = true,
  initialDate,
  bankNotification,
  onDismissBankNotification,
  onBankNotificationUnavailable,
  onClose,
  onQueued,
  onSaved,
}: CalendarQuickAddSheetProps) {
  const fieldId = useId();
  const memoRef = useRef<HTMLTextAreaElement>(null);
  const scrollBodyRef = useRef<HTMLDivElement>(null);
  const memoSuggestions = useMemoSuggestions();
  const [interactionReady, setInteractionReady] = useState(false);
  const [confirmingDismiss, setConfirmingDismiss] = useState(false);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const [dismissing, setDismissing] = useState(false);
  const [dismissError, setDismissError] = useState("");
  const {
    activeCurrency,
    amountInput,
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
    saving: formSaving,
    setMemo,
    spentDate,
  } = useSpendingForm({
    initialSpentDate: initialDate,
    ...(bankNotification ? {
      bankNotificationId: bankNotification.id,
      fixedInputCurrency: "VND" as const,
      initialAmount: bankNotification.amountVnd ?? "",
      initialMemo: bankNotification.memo,
      ...(bankNotification.category ? { initialCategory: bankNotification.category } : {}),
      onBankNotificationUnavailable,
    } : {}),
    onQueued,
    onSaved,
    showSavedPopupOnSuccess: false,
  });
  // 알림 무시 중에도 입력·닫기를 막는다.
  const saving = formSaving || dismissing;
  const initialAmount = bankNotification ? sanitizeCurrencyAmount(bankNotification.amountVnd ?? "", "VND") : "";
  const initialCategory = bankNotification?.category ?? "식비";
  const initialMemo = bankNotification?.memo ?? "";
  const hasDraft = hasQuickAddDraft({
    amountInput,
    category,
    spentDate,
    memo,
    initialAmount,
    initialCategory,
    initialSpentDate: initialDate,
    initialMemo,
  });

  function requestClose() {
    if (saving) return;
    if (hasDraft) {
      setConfirmingDiscard(true);
      return;
    }
    onClose();
  }

  // 시트를 열면 바로 금액을 입력할 수 있게 금액 칸에 포커스를 둔다.
  const { dialogRef, initialFocusRef } = useModalDialogFocus<HTMLInputElement>({
    autoFocus,
    closeDisabled: saving,
    onClose: requestClose,
  });

  // iPhone 키보드의 ∨·∧로 이동할 때 날짜 칸은 건너뛴다(금액 ↔ 메모). 날짜 칸을 직접 누르면 그대로 열린다.
  const dateFieldSkip = useDateFieldSkip(initialFocusRef, memoRef);
  useKeepFocusedFieldVisible(scrollBodyRef);

  useEffect(() => {
    const timer = window.setTimeout(() => setInteractionReady(true), 180);
    return () => window.clearTimeout(timer);
  }, []);

  const submitDisabled = !canSubmit || !activeCurrency || !spentDate || dismissing;

  async function handleDismiss() {
    if (!onDismissBankNotification || dismissing) return;
    setDismissing(true);
    setDismissError("");
    try {
      await onDismissBankNotification();
    } catch (error) {
      setDismissError(error instanceof Error ? error.message : "알림을 처리하지 못했습니다.");
    } finally {
      setDismissing(false);
    }
  }

  function blockEarlyInteraction(event: SyntheticEvent) {
    if (interactionReady) return;
    event.preventDefault();
    event.stopPropagation();
  }

  return (
    <BottomSheet
      dialogRef={dialogRef}
      scrollBodyRef={scrollBodyRef}
      titleId="calendar-quick-add-title"
      eyebrow={bankNotification ? "알림 등록" : "소비 입력"}
      title={formatDateLabel(initialDate)}
      busy={saving}
      draft={Boolean(hasDraft || confirmingDismiss || confirmingDiscard)}
      closeDisabled={saving}
      onClose={requestClose}
      // 시트를 연 손가락의 뒤늦은 클릭이 시트 안에 닿지 않게 처음 잠깐은 클릭을 무시한다.
      // pointer-events:none은 쓰지 않는다. 그 사이에 금액 칸 포커스가 들어가면 iPhone 키보드의 ∨(다음 칸) 버튼이 꺼진다.
      onMouseDownCapture={blockEarlyInteraction}
      onClickCapture={blockEarlyInteraction}
      overlay={(
        <>
          {bankNotification && confirmingDismiss && (
            <ConfirmDialog
              title="이 알림을 무시할까요?"
              description="소비 내역으로 등록하지 않고 분류 대기에서 지웁니다. 되돌릴 수 없습니다."
              details={[
                ["날짜", formatDateLabel(bankNotification.spentDate)],
                ["금액", bankNotification.amountVnd ? formatCurrencyAmount(bankNotification.amountVnd, "VND") : "알 수 없음"],
                ...(bankNotification.memo ? [["메모", bankNotification.memo] as [string, string]] : []),
              ]}
              confirmLabel="무시"
              onCancel={() => setConfirmingDismiss(false)}
              onConfirm={() => {
                setConfirmingDismiss(false);
                void handleDismiss();
              }}
            />
          )}

          {confirmingDiscard && (
            <ConfirmDialog
              title="입력한 내용을 버릴까요?"
              description="저장하지 않은 입력은 사라집니다."
              details={[
                ["날짜", formatDateLabel(spentDate || initialDate)],
                ["카테고리", category],
                ...(formattedInput ? [["금액", `${formattedInput} ${selectedCurrency}`] as [string, string]] : []),
                ...(memo.trim() ? [["메모", memo.trim()] as [string, string]] : []),
              ]}
              confirmLabel="버리기"
              onCancel={() => setConfirmingDiscard(false)}
              onConfirm={() => {
                setConfirmingDiscard(false);
                onClose();
              }}
            />
          )}
        </>
      )}
    >
      <form className="flex min-h-0 flex-col" onSubmit={handleSubmit}>
        {/* 키보드가 열려 시트가 줄어들면 이 영역만 스크롤하고, 저장/취소 줄은 아래에 남는다. */}
        <div
          ref={scrollBodyRef}
          onFocusCapture={(event) => keepFocusedFieldVisible(event.currentTarget, event.target)}
          className="scrollbar-hidden -mx-1 min-h-0 space-y-3 overflow-y-auto overscroll-contain px-1 py-1"
        >
          {bankNotification && (
            <div data-bank-notification-source className="rounded-md bg-[var(--surface-subtle)] px-3 py-2">
              <p className="text-xs font-semibold text-[var(--text-secondary)]">{BANK_NOTIFICATION_KIND_LABELS[bankNotification.kind]} 알림</p>
              <p className="mt-1 break-all text-xs text-[var(--text-muted)]">{bankNotification.rawText}</p>
            </div>
          )}

          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-[var(--text-secondary)]">사용금액</legend>
            <div className="grid grid-cols-2 gap-2">
              <label className="block min-w-0">
                <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">{selectedCurrency}</span>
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
                  className="h-11 w-full min-w-0 appearance-none rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-sm font-semibold tabular-nums text-[var(--foreground)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:bg-[var(--surface-subtle)] disabled:text-[var(--text-muted)]"
                  placeholder="0"
                />
              </label>
              <label className="block min-w-0">
                <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">KRW</span>
                <input
                  inputMode="numeric"
                  value={formattedKrw}
                  aria-invalid={Boolean(errors.amount)}
                  aria-describedby={errors.amount ? `${fieldId}-amount-error` : undefined}
                  disabled
                  readOnly
                  onKeyDown={(event) => focusMemoOnTab(event, memoRef.current)}
                  className="h-11 w-full min-w-0 appearance-none rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-sm font-semibold tabular-nums text-[var(--foreground)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:bg-[var(--surface-subtle)] disabled:text-[var(--text-muted)]"
                  placeholder="0"
                />
              </label>
            </div>
            {errors.amount && <p id={`${fieldId}-amount-error`} className="text-xs font-medium text-[var(--danger-fg)]">{errors.amount}</p>}
          </fieldset>

          <CategoryChips value={category} disabled={saving} onChange={handleCategoryChange} />

          <label className="block min-w-0">
            <span id={`${fieldId}-date-label`} className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">소비일자</span>
            <input
              type="date"
              {...dateFieldSkip}
              value={spentDate}
              aria-labelledby={`${fieldId}-date-label`}
              aria-invalid={Boolean(errors.spentDate)}
              aria-describedby={errors.spentDate ? `${fieldId}-date-error` : undefined}
              onChange={(event) => handleSpentDateChange(event.target.value)}
              className="h-11 w-full min-w-0 appearance-none rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--foreground)] outline-none focus:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            />
            {errors.spentDate && <p id={`${fieldId}-date-error`} className="mt-1 text-xs font-medium text-[var(--danger-fg)]">{errors.spentDate}</p>}
          </label>

          <MemoField
            value={memo}
            onChange={setMemo}
            onSelectSuggestion={(suggestion) => {
              if (suggestion.category) {
                handleCategoryChange(suggestion.category);
              }
            }}
            submitBlocked={saving}
            placeholder="선택 입력"
            textareaRef={memoRef}
            suggestions={memoSuggestions}
          />

          <div className="flex items-center justify-between gap-3 rounded-md bg-[var(--accent-soft)] px-3 py-2">
            <span className="text-xs font-semibold text-[var(--accent-strong)]">환율 상태</span>
            <span className="text-xs font-semibold tabular-nums text-[var(--accent-strong)]">
              {!offlineMode && displayRate ? `${displayRate} · ` : ""}
              {offlineMode ? "동기화 시 재계산" : ratePending ? "조회 중" : rateStatus}
            </span>
          </div>
        </div>

        <div className="shrink-0 space-y-3 pt-3">
          {saveState.message && (
            <StatusMessage role={saveState.type === "error" ? "alert" : "status"} tone={saveState.type} size="xs">
              {saveState.message}
            </StatusMessage>
          )}
          {dismissError && (
            <StatusMessage role="alert" tone="error" size="xs">
              {dismissError}
            </StatusMessage>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            {bankNotification ? (
              <ActionButton type="button" disabled={saving} onClick={() => setConfirmingDismiss(true)} size="md" variant="danger">
                {dismissing ? "처리 중" : "알림 무시"}
              </ActionButton>
            ) : (
              <ActionButton type="button" disabled={saving} onClick={requestClose} size="md" variant="muted">
                취소
              </ActionButton>
            )}
            <ActionButton type="submit" disabled={submitDisabled} size="md">
              {formSaving ? "저장 중" : "저장"}
            </ActionButton>
          </div>
        </div>
      </form>
    </BottomSheet>
  );
}
