import type { SpendingCategory } from "@/types/transactions";

export type QuickAddDraftState = {
  amountInput: string;
  category: SpendingCategory;
  spentDate: string;
  memo: string;
  initialAmount: string;
  initialCategory: SpendingCategory;
  initialSpentDate: string;
  initialMemo: string;
};

export type TransactionEditDraftValues = {
  spentDate: string;
  category: SpendingCategory;
  inputAmount: string;
  memo: string;
};

/** 소비 입력 시트(일반·알림 등록)에서 초기값 대비 저장하지 않은 변경이 있는지 판정한다. */
export function hasQuickAddDraft({
  amountInput,
  category,
  spentDate,
  memo,
  initialAmount,
  initialCategory,
  initialSpentDate,
  initialMemo,
}: QuickAddDraftState): boolean {
  return (
    amountInput !== initialAmount
    || category !== initialCategory
    || spentDate !== initialSpentDate
    || memo.trim() !== initialMemo.trim()
  );
}

/** 소비 수정 시트에서 원래 거래 기록 대비 저장하지 않은 변경이 있는지 판정한다. */
export function hasTransactionEditDraft(
  initial: TransactionEditDraftValues,
  current: TransactionEditDraftValues,
): boolean {
  return (
    current.inputAmount !== initial.inputAmount
    || current.category !== initial.category
    || current.spentDate !== initial.spentDate
    || current.memo.trim() !== initial.memo.trim()
  );
}
