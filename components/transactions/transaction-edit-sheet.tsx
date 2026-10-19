"use client";

import { X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { useAppSettings } from "@/components/settings/app-settings-provider";
import type { EditTransactionState } from "@/components/transactions/transaction-edit-types";
import { ActionButton } from "@/components/ui/action-button";
import { useModalDialogFocus } from "@/components/ui/use-modal-dialog-focus";
import { formatCurrencyInput, convertCurrencyToKrw, convertKrwToVnd, formatIntegerAmount } from "@/lib/fx/money";
import { getCurrencyFractionDigits, sanitizeCurrencyAmount } from "@/lib/fx/currency";
import { isDecimalCaretToken, preserveFormattedNumberCaret } from "@/lib/input/caret";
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

type EditFormState = Omit<EditTransactionState, "amountVnd" | "amountKrw">;

function isUsableRate(rate: string | null | undefined): rate is string {
  if (typeof rate !== "string") return false;
  const trimmed = rate.trim();
  return /^\d+(\.\d+)?$/.test(trimmed) && Number(trimmed) > 0;
}

function keepFocusedFieldVisible(body: HTMLDivElement, field: HTMLElement) {
  if (!body.contains(field)) {
    return;
  }

  const bodyBounds = body.getBoundingClientRect();
  const fieldBounds = field.getBoundingClientRect();

  if (fieldBounds.top < bodyBounds.top || fieldBounds.height > body.clientHeight) {
    body.scrollTop += fieldBounds.top - bodyBounds.top;
  } else if (fieldBounds.bottom > bodyBounds.bottom) {
    body.scrollTop += fieldBounds.bottom - bodyBounds.bottom;
  }
}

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
  const { ratesToKrw } = useAppSettings();
  const initialInputAmount = transaction.inputAmount
    ?? (transaction.inputCurrency === "VND" ? transaction.amountVnd : transaction.amountKrw);
  const [form, setForm] = useState<EditFormState>({
    spentDate: transaction.spentDate,
    category: transaction.category,
    inputAmount: initialInputAmount,
    activeCurrency: transaction.inputCurrency,
    memo: transaction.memo ?? "",
  });
  const storedInputToKrw = transaction.inputToKrw
    ?? (transaction.inputCurrency === "VND" ? transaction.vndToKrw : transaction.inputCurrency === "KRW" ? "1" : null);
  const inputToKrw = isUsableRate(storedInputToKrw) ? storedInputToKrw : ratesToKrw[transaction.inputCurrency];
  const vndToKrw = isUsableRate(transaction.vndToKrw) ? transaction.vndToKrw : ratesToKrw.VND;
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

    try {
      const amountKrw = convertCurrencyToKrw(form.inputAmount, transaction.inputCurrency, inputToKrw);

      return {
        amountVnd: amountKrw ? convertKrwToVnd(amountKrw, vndToKrw) : "",
        amountKrw,
      };
    } catch {
      return { amountVnd: "", amountKrw: "" };
    }
  }, [form.inputAmount, initialInputAmount, inputToKrw, transaction.amountKrw, transaction.amountVnd, transaction.inputCurrency, vndToKrw]);
  const { dialogRef, initialFocusRef } = useModalDialogFocus({
    closeDisabled: saving || deleting,
    onClose,
  });

  useEffect(() => {
    const body = scrollBodyRef.current;

    if (!body) {
      return;
    }

    const observer = new ResizeObserver(() => {
      if (document.activeElement instanceof HTMLElement) {
        keepFocusedFieldVisible(body, document.activeElement);
      }
    });
    observer.observe(body);

    return () => observer.disconnect();
  }, []);

  function handleInputChange(value: string) {
    const nextAmount = sanitizeCurrencyAmount(value, transaction.inputCurrency);
    setForm((prev) => ({
      ...prev,
      inputAmount: nextAmount,
      activeCurrency: nextAmount ? transaction.inputCurrency : null,
    }));
  }

  const submitDisabled = saving
    || deleting
    || !form.activeCurrency
    || !amounts.amountVnd
    || !amounts.amountKrw
    || !form.spentDate;

  return (
    <div data-app-overlay className="absolute inset-0 z-40 flex items-end bg-slate-950/35">
      <div
        ref={dialogRef}
        role="dialog"
        data-pull-refresh-busy={saving || deleting}
        aria-modal="true"
        aria-labelledby="transaction-edit-title"
        className="flex max-h-[calc(100%-2rem)] min-h-0 w-full flex-col overflow-hidden rounded-t-2xl bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl"
      >
        <div className="mb-4 flex shrink-0 items-center justify-between">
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
            className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-slate-100 text-slate-600 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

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
          className="scrollbar-hidden min-h-0 space-y-3 overflow-y-auto overscroll-contain"
        >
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
                <span className="mb-1 block text-xs font-medium text-slate-500">{transaction.inputCurrency}</span>
                <input
                  inputMode={getCurrencyFractionDigits(transaction.inputCurrency) > 0 ? "decimal" : "numeric"}
                  value={formatCurrencyInput(form.inputAmount, transaction.inputCurrency)}
                  disabled={saving || deleting}
                  onKeyDown={(event) => focusMemoOnTab(event, memoRef.current)}
                  onChange={(event) => {
                    preserveFormattedNumberCaret(event.currentTarget, isDecimalCaretToken);
                    handleInputChange(event.currentTarget.value);
                  }}
                  className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold outline-none focus:border-[var(--accent)] disabled:bg-slate-100 disabled:text-slate-500"
                />
              </label>
              <label className="block w-full min-w-0">
                <span className="mb-1 block text-xs font-medium text-slate-500">KRW 환산</span>
                <input
                  inputMode="numeric"
                  value={formatIntegerAmount(amounts.amountKrw)}
                  disabled
                  readOnly
                  onKeyDown={(event) => focusMemoOnTab(event, memoRef.current)}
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

        <div className="mt-4 grid shrink-0 grid-cols-2 gap-2">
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
