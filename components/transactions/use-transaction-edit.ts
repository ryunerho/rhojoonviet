"use client";

import { useState } from "react";

import type {
  DeletedTransactionEdit,
  EditTransactionState,
  SavedTransactionEdit,
} from "@/components/transactions/transaction-edit-types";
import { invalidateMonthlyTransactionsCache } from "@/components/transactions/use-monthly-transactions";
import { sanitizeIntegerInput } from "@/lib/fx/money";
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

    const amountVnd = sanitizeIntegerInput(next.amountVnd);
    const amountKrw = sanitizeIntegerInput(next.amountKrw);
    const inputAmount = next.activeCurrency === "VND" ? amountVnd : amountKrw;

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
          memo: next.memo.trim() || null,
        }),
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? "수정에 실패했습니다.");
      }

      invalidateMonthlyTransactionsCache();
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
