"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, type SyntheticEvent } from "react";

import { useSpendingForm } from "@/components/forms/use-spending-form";
import { ActionButton } from "@/components/ui/action-button";
import { CategoryChips } from "@/components/ui/category-chips";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { MemoField } from "@/components/ui/memo-field";
import { StatusMessage } from "@/components/ui/status-message";
import { useDateFieldSkip } from "@/components/ui/use-date-field-skip";
import { keepFocusedFieldVisible, useKeepFocusedFieldVisible } from "@/components/ui/use-keep-focused-field-visible";
import { useKeyboardViewport } from "@/components/ui/use-keyboard-viewport";
import { useModalDialogFocus } from "@/components/ui/use-modal-dialog-focus";
import { BANK_NOTIFICATION_KIND_LABELS, type PendingBankNotification } from "@/lib/bank-notification/pending";
import { formatDateLabel } from "@/lib/calendar/date";
import { formatCurrencyAmount } from "@/lib/fx/currency";
import { isDecimalCaretToken, preserveFormattedNumberCaret } from "@/lib/input/caret";
import { focusMemoOnTab } from "@/lib/input/memo-navigation";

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
  const [interactionReady, setInteractionReady] = useState(false);
  const [confirmingDismiss, setConfirmingDismiss] = useState(false);
  const [dismissing, setDismissing] = useState(false);
  const [dismissError, setDismissError] = useState("");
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
  // 시트를 열면 바로 금액을 입력할 수 있게 금액 칸에 포커스를 둔다.
  const { dialogRef, initialFocusRef } = useModalDialogFocus<HTMLInputElement>({
    autoFocus,
    closeDisabled: saving,
    onClose,
  });

  // iPhone 키보드의 ∨·∧로 이동할 때 날짜 칸은 건너뛴다(금액 ↔ 메모). 날짜 칸을 직접 누르면 그대로 열린다.
  const dateFieldSkip = useDateFieldSkip(initialFocusRef, memoRef);
  useKeepFocusedFieldVisible(scrollBodyRef);
  const { keyboardOpen, overlayStyle } = useKeyboardViewport();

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
    <div data-app-overlay style={overlayStyle} className="absolute inset-0 z-40 flex items-end bg-slate-950/35">
      <div
        ref={dialogRef}
        role="dialog"
        data-pull-refresh-busy={saving}
        aria-modal="true"
        aria-labelledby="calendar-quick-add-title"
        className={[
          "flex min-h-0 w-full flex-col overflow-hidden rounded-t-2xl bg-white p-4 shadow-2xl",
          // 키보드가 열려 있으면 화면 아래 안전 영역이 키보드 뒤라 여백이 필요 없다.
          keyboardOpen ? "max-h-[calc(100%-1rem)] pb-3" : "max-h-[calc(100%-2rem)] pb-[calc(1rem+env(safe-area-inset-bottom))]",
        ].join(" ")}
        // 시트를 연 손가락의 뒤늦은 클릭이 시트 안에 닿지 않게 처음 잠깐은 클릭을 무시한다.
        // pointer-events:none은 쓰지 않는다. 그 사이에 금액 칸 포커스가 들어가면 iPhone 키보드의 ∨(다음 칸) 버튼이 꺼진다.
        onMouseDownCapture={blockEarlyInteraction}
        onClickCapture={blockEarlyInteraction}
      >
        <div className="mb-4 flex shrink-0 items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-[var(--accent-strong)]">{bankNotification ? "알림 등록" : "소비 입력"}</p>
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

        <form className="flex min-h-0 flex-col" onSubmit={handleSubmit}>
        {/* 키보드가 열려 시트가 줄어들면 이 영역만 스크롤하고, 저장/취소 줄은 아래에 남는다. */}
        <div
          ref={scrollBodyRef}
          onFocusCapture={(event) => keepFocusedFieldVisible(event.currentTarget, event.target)}
          className="scrollbar-hidden min-h-0 space-y-3 overflow-y-auto overscroll-contain"
        >
          {bankNotification && (
            <div data-bank-notification-source className="rounded-md bg-slate-50 px-3 py-2">
              <p className="text-xs font-semibold text-slate-600">{BANK_NOTIFICATION_KIND_LABELS[bankNotification.kind]} 알림</p>
              <p className="mt-1 break-all text-xs text-slate-500">{bankNotification.rawText}</p>
            </div>
          )}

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
              {...dateFieldSkip}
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
            <ActionButton type="submit" disabled={submitDisabled} size="md">
              {formSaving ? "저장 중" : "저장"}
            </ActionButton>
            {bankNotification ? (
              <ActionButton type="button" disabled={saving} onClick={() => setConfirmingDismiss(true)} size="md" variant="danger">
                {dismissing ? "처리 중" : "알림 무시"}
              </ActionButton>
            ) : (
              <ActionButton type="button" disabled={saving} onClick={onClose} size="md" variant="muted">
                취소
              </ActionButton>
            )}
          </div>
        </div>
        </form>
      </div>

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
    </div>
  );
}
