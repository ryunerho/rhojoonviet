"use client";

import { useState } from "react";

import type {
  DeletedTransactionEdit,
  EditTransactionState,
  SavedTransactionEdit,
} from "@/components/transactions/transaction-edit-types";
import {
  deleteTransaction,
  saveTransactionEdit,
  TRANSACTION_DELETE_FAILED_MESSAGE,
  TRANSACTION_EDIT_FAILED_MESSAGE,
} from "@/lib/client/transaction-save-gateway";
import { sanitizeCurrencyAmount } from "@/lib/fx/currency";
import type { CalendarTransaction } from "@/types/calendar";

type UseTransactionEditOptions = {
  onMessage: (message: string) => void;
  onSaved: (result: SavedTransactionEdit) => Promise<void> | void;
  onDeleted: (result: DeletedTransactionEdit) => Promise<void> | void;
};

export function useTransactionEdit({
  onMessage,
  onSaved,
  onDeleted,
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
      // API 호출·응답 해석·캐시 반영은 화면 저장 경로 module이 한다 (Task 90).
      const result = await saveTransactionEdit(transaction, {
        spentDate: next.spentDate,
        category: next.category,
        amountVnd,
        amountKrw,
        inputCurrency: activeCurrency,
        inputAmount,
        memo: next.memo.trim() || null,
      });

      if (result.kind !== "ok") {
        onMessage(result.message);
        return;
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
      onMessage(error instanceof Error ? error.message : TRANSACTION_EDIT_FAILED_MESSAGE);
    } finally {
      setSaving(false);
    }
  }

  // 사용자 확인은 TransactionEditSheet의 ConfirmDialog가 받은 뒤 호출된다.
  async function deleteEdit() {
    if (!editingTransaction) {
      return;
    }

    const transaction = editingTransaction;
    setDeleting(true);
    onMessage("");

    try {
      const result = await deleteTransaction(transaction);

      if (result.kind !== "ok") {
        onMessage(result.message);
        return;
      }

      setEditingTransaction(null);
      await onDeleted({ transaction });
    } catch (error) {
      onMessage(error instanceof Error ? error.message : TRANSACTION_DELETE_FAILED_MESSAGE);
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
