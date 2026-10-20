"use client";

import { useState } from "react";

import type {
  DeletedTransactionEdit,
  EditTransactionState,
  SavedTransactionEdit,
} from "@/components/transactions/transaction-edit-types";
import { applyTransactionToCache, invalidateMonthlyTransactionsCache } from "@/lib/client/transaction-cache";
import { sanitizeCurrencyAmount } from "@/lib/fx/currency";
import type { CalendarTransaction } from "@/types/calendar";

type UseTransactionEditOptions = {
  onMessage: (message: string) => void;
  onSaved: (result: SavedTransactionEdit) => Promise<void> | void;
  onDeleted: (result: DeletedTransactionEdit) => Promise<void> | void;
  confirmDelete?: (transaction: CalendarTransaction) => boolean;
};

export function useTransactionEdit({
  onMessage,
  onSaved,
  onDeleted,
  confirmDelete = () => window.confirm("정말 삭제하시겠습니까?"),
}: UseTransactionEditOptions) {
  const [editingTransaction, setEditingTransaction] = useState<CalendarTransaction | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  function openEdit(transaction: CalendarTransaction) {
    setEditingTransaction(transaction);
    onMessage("");
  }

  function closeEdit() {
    setEditingTransaction(null);
  }

  async function saveEdit(next: EditTransactionState) {
    if (!editingTransaction) {
      return;
    }

    onMessage("");

    if (!next.activeCurrency) {
      onMessage("입력 금액을 확인해 주세요.");
      return;
    }

    const activeCurrency = next.activeCurrency;
    const inputAmount = sanitizeCurrencyAmount(next.inputAmount, activeCurrency);
    const amountVnd = next.amountVnd;
    const amountKrw = next.amountKrw;

    if (!amountVnd || !amountKrw || !inputAmount || !next.spentDate) {
      onMessage("입력 금액과 소비일자를 확인해 주세요.");
      return;
    }

    const transaction = editingTransaction;
    setSaving(true);

    try {
      const response = await fetch(`/api/transactions/${transaction.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          spentDate: next.spentDate,
          category: next.category,
          amountVnd,
          amountKrw,
          inputCurrency: next.activeCurrency,
          inputAmount,
          ...(editingTransaction.inputToKrw ? { inputToKrw: editingTransaction.inputToKrw } : {}),
          memo: next.memo.trim() || null,
        }),
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? "수정에 실패했습니다.");
      }

      const payload = (await response.json()) as { transaction?: { id?: string } };

      if (next.spentDate.slice(0, 7) !== transaction.spentDate.slice(0, 7)) {
        // 월이 바뀌면 이전 월 캐시에서 지워야 하므로 통째로 무효화한다.
        invalidateMonthlyTransactionsCache();
      } else {
        applyTransactionToCache({
          id: payload.transaction?.id ?? transaction.id,
          spentDate: next.spentDate,
          category: next.category,
          amountVnd,
          amountKrw,
          inputCurrency: activeCurrency,
          inputAmount,
          inputToKrw: transaction.inputToKrw ?? null,
          vndToKrw: transaction.vndToKrw,
          memo: next.memo.trim() || null,
        });
      }

      setEditingTransaction(null);
      await onSaved({
        transaction,
        next,
        amountVnd,
        amountKrw,
        inputAmount,
      });
    } catch (error) {
      onMessage(error instanceof Error ? error.message : "수정에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteEdit() {
    if (!editingTransaction || !confirmDelete(editingTransaction)) {
      return;
    }

    const transaction = editingTransaction;
    setDeleting(true);
    onMessage("");

    try {
      const response = await fetch(`/api/transactions/${transaction.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? "삭제에 실패했습니다.");
      }

      invalidateMonthlyTransactionsCache();
      setEditingTransaction(null);
      await onDeleted({ transaction });
    } catch (error) {
      onMessage(error instanceof Error ? error.message : "삭제에 실패했습니다.");
    } finally {
      setDeleting(false);
    }
  }

  return {
    editingTransaction,
    saving,
    deleting,
    openEdit,
    closeEdit,
    saveEdit,
    deleteEdit,
  };
}
