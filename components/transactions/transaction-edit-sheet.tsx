"use client";

import { X } from "lucide-react";
import { useRef, useState } from "react";

import type { EditTransactionState } from "@/components/transactions/transaction-edit-types";
import { ActionButton } from "@/components/ui/action-button";
import { useModalDialogFocus } from "@/components/ui/use-modal-dialog-focus";
import { convertKrwToVnd, convertVndToKrw, formatIntegerAmount, sanitizeIntegerInput } from "@/lib/fx/money";
import { preserveFormattedNumberCaret } from "@/lib/input/caret";
import { focusMemoOnTab } from "@/lib/input/memo-navigation";
import { shouldSubmitMemoOnEnter } from "@/lib/input/memo-submit";
import type { CalendarTransaction } from "@/types/calendar";
import { SPENDING_CATEGORIES, type SpendingCategory } from "@/types/transactions";

type TransactionEditSheetProps = {
  transaction: CalendarTransaction;
  saving: boolean;
  deleting: boolean;
  onClose: () => void;
  onSave: (next: EditTransactionState) => void;
  onDelete: () => void;
};

export function TransactionEditSheet({
  transaction,
  saving,
  deleting,
  onClose,
  onSave,
  onDelete,
}: TransactionEditSheetProps) {
  const memoRef = useRef<HTMLTextAreaElement>(null);
  const [form, setForm] = useState<EditTransactionState>({
    spentDate: transaction.spentDate,
    category: transaction.category,
    amountVnd: transaction.amountVnd,
    amountKrw: transaction.amountKrw,
    activeCurrency: transaction.inputCurrency,
    memo: transaction.memo ?? "",
  });
  const { dialogRef, initialFocusRef } = useModalDialogFocus({
    closeDisabled: saving || deleting,
    onClose,
  });

  function handleVndChange(value: string) {
    const nextAmount = sanitizeIntegerInput(value);

    setForm((prev) => ({
      ...prev,
      amountVnd: nextAmount,
      amountKrw: nextAmount ? convertVndToKrw(nextAmount, transaction.vndToKrw) : "",
      activeCurrency: nextAmount ? "VND" : null,
    }));
  }

  function handleKrwChange(value: string) {
    const nextAmount = sanitizeIntegerInput(value);

    setForm((prev) => ({
      ...prev,
      amountVnd: nextAmount ? convertKrwToVnd(nextAmount, transaction.vndToKrw) : "",
      amountKrw: nextAmount,
      activeCurrency: nextAmount ? "KRW" : null,
    }));
  }

  const submitDisabled = saving
    || deleting
    || !form.activeCurrency
    || !form.amountVnd
    || !form.amountKrw
    || !form.spentDate;

  return (
    <div className="absolute inset-0 z-40 flex items-end bg-slate-950/35">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="transaction-edit-title"
        className="w-full rounded-t-2xl bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-[var(--accent-strong)]">소비 수정</p>
            <h2 id="transaction-edit-title" className="text-xl font-semibold text-slate-950">{transaction.spentDate}</h2>
          </div>
          <button
            ref={initialFocusRef}
            type="button"
            aria-label="닫기"
            disabled={saving || deleting}
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-md bg-slate-100 text-slate-600 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();

            if (!submitDisabled) {
              onSave(form);
            }
          }}
        >
        <div className="space-y-3">
          <label className="block w-full min-w-0">
            <span className="mb-1 block text-xs font-semibold text-slate-600">카테고리</span>
            <select
              value={form.category}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, category: event.target.value as SpendingCategory }))
              }
              className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[var(--accent)]"
            >
              {SPENDING_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>

          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-slate-600">금액</legend>
            <div className="grid grid-cols-2 gap-2">
              <label className="block w-full min-w-0">
                <span className="mb-1 block text-xs font-medium text-slate-500">VND</span>
                <input
                  inputMode="numeric"
                  value={formatIntegerAmount(form.amountVnd)}
                  disabled={form.activeCurrency === "KRW"}
                  onKeyDown={(event) => focusMemoOnTab(event, memoRef.current)}
                  onChange={(event) => {
                    preserveFormattedNumberCaret(event.currentTarget);
                    handleVndChange(event.currentTarget.value);
                  }}
                  className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold outline-none focus:border-[var(--accent)] disabled:bg-slate-100 disabled:text-slate-500"
                />
              </label>
              <label className="block w-full min-w-0">
                <span className="mb-1 block text-xs font-medium text-slate-500">KRW</span>
                <input
                  inputMode="numeric"
                  value={formatIntegerAmount(form.amountKrw)}
                  disabled={form.activeCurrency === "VND"}
                  onKeyDown={(event) => focusMemoOnTab(event, memoRef.current)}
                  onChange={(event) => {
                    preserveFormattedNumberCaret(event.currentTarget);
                    handleKrwChange(event.currentTarget.value);
                  }}
                  className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold outline-none focus:border-[var(--accent)] disabled:bg-slate-100 disabled:text-slate-500"
                />
              </label>
            </div>
          </fieldset>

          <label className="block w-full min-w-0">
            <span className="mb-1 block text-xs font-semibold text-slate-600">소비일자</span>
            <input
              type="date"
              value={form.spentDate}
              onChange={(event) => setForm((prev) => ({ ...prev, spentDate: event.target.value }))}
              className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[var(--accent)]"
            />
          </label>

          <label className="block w-full min-w-0">
            <span className="mb-1 block text-xs font-semibold text-slate-600">메모</span>
            <textarea
              ref={memoRef}
              rows={3}
              value={form.memo}
              onChange={(event) => setForm((prev) => ({ ...prev, memo: event.target.value }))}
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

                if (!saving && !deleting) {
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              className="w-full min-w-0 resize-none appearance-none rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            />
          </label>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <ActionButton
            type="submit"
            disabled={submitDisabled}
            size="md"
          >
            {saving ? "저장 중" : "수정 저장"}
          </ActionButton>
          <ActionButton
            type="button"
            disabled={saving || deleting}
            onClick={onDelete}
            size="md"
            variant="danger"
          >
            {deleting ? "삭제 중" : "항목 삭제"}
          </ActionButton>
        </div>
        </form>
      </div>
    </div>
  );
}
