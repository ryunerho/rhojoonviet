"use client";

import { useMemo, useRef, useState } from "react";

import { useAppSettings } from "@/components/settings/app-settings-provider";
import { useMemoSuggestions } from "@/components/transactions/use-memo-suggestions";
import type { EditTransactionState } from "@/components/transactions/transaction-edit-types";
import { ActionButton } from "@/components/ui/action-button";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { CategoryChips } from "@/components/ui/category-chips";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { MemoField } from "@/components/ui/memo-field";
import { useDateFieldSkip } from "@/components/ui/use-date-field-skip";
import { keepFocusedFieldVisible, useKeepFocusedFieldVisible } from "@/components/ui/use-keep-focused-field-visible";
import { useModalDialogFocus } from "@/components/ui/use-modal-dialog-focus";
import { formatDateLabel } from "@/lib/calendar/date";
import { formatCurrencyInput, formatIntegerAmount } from "@/lib/fx/money";
import { formatCurrencyAmount, getCurrencyFractionDigits, sanitizeCurrencyAmount } from "@/lib/fx/currency";
import { isDecimalCaretToken, preserveFormattedNumberCaret } from "@/lib/input/caret";
import { focusMemoOnTab } from "@/lib/input/memo-navigation";
import { hasTransactionEditDraft } from "@/lib/transactions/sheet-draft";
import { buildTransactionRecordAmounts, isStoredRate, resolveStoredInputToKrw } from "@/lib/transactions/transaction-record";
import type { CalendarTransaction } from "@/types/calendar";

type TransactionEditSheetProps = {
  transaction: CalendarTransaction;
  saving: boolean;
  deleting: boolean;
  onClose: () => void;
  onSave: (next: EditTransactionState) => void;
  onDelete: () => void;
};

type EditFormState = Omit<EditTransactionState, "amountVnd" | "amountKrw">;

export function TransactionEditSheet({
  transaction,
  saving,
  deleting,
  onClose,
  onSave,
  onDelete,
}: TransactionEditSheetProps) {
  const scrollBodyRef = useRef<HTMLDivElement>(null);
  const memoRef = useRef<HTMLTextAreaElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const memoSuggestions = useMemoSuggestions();
  const { ratesToKrw } = useAppSettings();
  const initialInputAmount = transaction.inputAmount
    ?? (transaction.inputCurrency === "VND" ? transaction.amountVnd : transaction.amountKrw);
  const initialMemo = transaction.memo ?? "";
  const [form, setForm] = useState<EditFormState>({
    spentDate: transaction.spentDate,
    category: transaction.category,
    inputAmount: initialInputAmount,
    activeCurrency: transaction.inputCurrency,
    memo: initialMemo,
  });
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const busy = saving || deleting;
  const hasDraft = hasTransactionEditDraft(
    {
      spentDate: transaction.spentDate,
      category: transaction.category,
      inputAmount: initialInputAmount,
      memo: initialMemo,
    },
    form,
  );

  function requestClose() {
    if (busy) return;
    if (hasDraft) {
      setConfirmingDiscard(true);
      return;
    }
    onClose();
  }

  // 옛 거래의 대체값은 수정 API와 같은 규칙(resolveStoredInputToKrw)으로 정한다.
  const storedInputToKrw = resolveStoredInputToKrw(transaction);
  const inputToKrw = isStoredRate(storedInputToKrw) ? storedInputToKrw : ratesToKrw[transaction.inputCurrency];
  const vndToKrw = isStoredRate(transaction.vndToKrw) ? transaction.vndToKrw : ratesToKrw.VND;
  // 금액은 저장 시점 환율(D-014)을 우선 쓰고, 저장 환율이 없을 때만 설정 환율이 도착하는 대로 다시 계산한다.
  const amounts = useMemo(() => {
    if (!form.inputAmount) {
      return { amountVnd: "", amountKrw: "" };
    }

    if (form.inputAmount === initialInputAmount) {
      return { amountVnd: transaction.amountVnd, amountKrw: transaction.amountKrw };
    }

    if (!inputToKrw || !vndToKrw) {
      return { amountVnd: "", amountKrw: "" };
    }

    // 환산할 수 없거나 반올림해 0원이면 빈 값이라 저장 버튼이 꺼진다(서버도 거부한다).
    const record = buildTransactionRecordAmounts({ inputCurrency: transaction.inputCurrency, inputAmount: form.inputAmount, inputToKrw, vndToKrw });
    return record ? { amountVnd: record.amountVnd, amountKrw: record.amountKrw } : { amountVnd: "", amountKrw: "" };
  }, [form.inputAmount, initialInputAmount, inputToKrw, transaction.amountKrw, transaction.amountVnd, transaction.inputCurrency, vndToKrw]);
  const { dialogRef, initialFocusRef } = useModalDialogFocus({
    closeDisabled: busy,
    onClose: requestClose,
  });

  // iPhone 키보드의 ∨·∧로 이동할 때 날짜 칸은 건너뛴다(금액 ↔ 메모). 날짜 칸을 직접 누르면 그대로 열린다.
  const dateFieldSkip = useDateFieldSkip(amountRef, memoRef);
  useKeepFocusedFieldVisible(scrollBodyRef);

  function handleInputChange(value: string) {
    const nextAmount = sanitizeCurrencyAmount(value, transaction.inputCurrency);
    setForm((prev) => ({
      ...prev,
      inputAmount: nextAmount,
      activeCurrency: nextAmount ? transaction.inputCurrency : null,
    }));
  }

  const submitDisabled = busy
    || !form.activeCurrency
    || !amounts.amountVnd
    || !amounts.amountKrw
    || !form.spentDate;

  return (
    <BottomSheet
      dialogRef={dialogRef}
      closeButtonRef={initialFocusRef}
      scrollBodyRef={scrollBodyRef}
      titleId="transaction-edit-title"
      eyebrow="소비 수정"
      title={formatDateLabel(transaction.spentDate)}
      busy={busy}
      draft={Boolean(hasDraft || confirmingDelete || confirmingDiscard)}
      closeDisabled={busy}
      onClose={requestClose}
      overlay={(
        <>
          {confirmingDelete && (
            <ConfirmDialog
              title="이 소비 내역을 삭제할까요?"
              details={[
                ["날짜", formatDateLabel(transaction.spentDate)],
                ["카테고리", transaction.category],
                ["금액", formatCurrencyAmount(initialInputAmount, transaction.inputCurrency)],
                ...(transaction.memo ? [["메모", transaction.memo] as [string, string]] : []),
              ]}
              confirmLabel="삭제"
              onCancel={() => setConfirmingDelete(false)}
              onConfirm={() => {
                setConfirmingDelete(false);
                onDelete();
              }}
            />
          )}

          {confirmingDiscard && (
            <ConfirmDialog
              title="수정한 내용을 버릴까요?"
              description="저장하지 않은 수정 내용은 사라집니다. 이미 저장한 거래 기록은 그대로입니다."
              details={[
                ["날짜", formatDateLabel(form.spentDate || transaction.spentDate)],
                ["카테고리", form.category],
                ...(form.inputAmount ? [["금액", formatCurrencyAmount(form.inputAmount, transaction.inputCurrency)] as [string, string]] : []),
                ...(form.memo.trim() ? [["메모", form.memo.trim()] as [string, string]] : []),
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
      <form
        className="flex min-h-0 flex-col"
        onSubmit={(event) => {
          event.preventDefault();

          if (!submitDisabled) {
            onSave({ ...form, amountVnd: amounts.amountVnd, amountKrw: amounts.amountKrw });
          }
        }}
      >
        <div
          ref={scrollBodyRef}
          onFocusCapture={(event) => keepFocusedFieldVisible(event.currentTarget, event.target)}
          className="scrollbar-hidden -mx-1 min-h-0 space-y-3 overflow-y-auto overscroll-contain px-1 py-1"
        >
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-[var(--text-secondary)]">사용금액</legend>
            <div className="grid grid-cols-2 gap-2">
              <label className="block w-full min-w-0">
                <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">{transaction.inputCurrency}</span>
                <input
                  ref={amountRef}
                  inputMode={getCurrencyFractionDigits(transaction.inputCurrency) > 0 ? "decimal" : "numeric"}
                  value={formatCurrencyInput(form.inputAmount, transaction.inputCurrency)}
                  disabled={busy}
                  onKeyDown={(event) => focusMemoOnTab(event, memoRef.current)}
                  onChange={(event) => {
                    preserveFormattedNumberCaret(event.currentTarget, isDecimalCaretToken);
                    handleInputChange(event.currentTarget.value);
                  }}
                  className="h-11 w-full min-w-0 appearance-none rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-sm font-semibold tabular-nums text-[var(--foreground)] outline-none focus:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:bg-[var(--surface-subtle)] disabled:text-[var(--text-muted)]"
                />
              </label>
              <label className="block w-full min-w-0">
                <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">KRW</span>
                <input
                  inputMode="numeric"
                  value={formatIntegerAmount(amounts.amountKrw)}
                  disabled
                  readOnly
                  onKeyDown={(event) => focusMemoOnTab(event, memoRef.current)}
                  className="h-11 w-full min-w-0 appearance-none rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-sm font-semibold tabular-nums text-[var(--foreground)] outline-none focus:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:bg-[var(--surface-subtle)] disabled:text-[var(--text-muted)]"
                />
              </label>
            </div>
          </fieldset>

          <CategoryChips
            value={form.category}
            disabled={busy}
            onChange={(category) => setForm((prev) => ({ ...prev, category }))}
          />

          <label className="block w-full min-w-0">
            <span className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">소비일자</span>
            <input
              type="date"
              {...dateFieldSkip}
              value={form.spentDate}
              onChange={(event) => setForm((prev) => ({ ...prev, spentDate: event.target.value }))}
              className="h-11 w-full min-w-0 appearance-none rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--foreground)] outline-none focus:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            />
          </label>

          <MemoField
            value={form.memo}
            onChange={(memo) => setForm((prev) => ({ ...prev, memo }))}
            onSelectSuggestion={(suggestion) => {
              const nextCategory = suggestion.category;
              if (nextCategory) {
                setForm((prev) => ({ ...prev, category: nextCategory }));
              }
            }}
            submitBlocked={busy}
            textareaRef={memoRef}
            suggestions={memoSuggestions}
          />
        </div>

        <div className="mt-4 grid shrink-0 grid-cols-2 gap-2">
          <ActionButton
            type="button"
            disabled={busy}
            onClick={() => setConfirmingDelete(true)}
            size="md"
            variant="danger"
          >
            {deleting ? "삭제 중" : "항목 삭제"}
          </ActionButton>
          <ActionButton
            type="submit"
            disabled={submitDisabled}
            size="md"
          >
            {saving ? "저장 중" : "수정 저장"}
          </ActionButton>
        </div>
      </form>
    </BottomSheet>
  );
}
