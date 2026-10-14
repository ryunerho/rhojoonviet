import type { CurrencyCode } from "@/lib/fx/currency";
import type { CalendarTransaction } from "@/types/calendar";
import type { SpendingCategory } from "@/types/transactions";

export type EditTransactionState = {
  spentDate: string;
  category: SpendingCategory;
  amountVnd: string;
  amountKrw: string;
  inputAmount: string;
  activeCurrency: CurrencyCode | null;
  memo: string;
};

export type SavedTransactionEdit = {
  transaction: CalendarTransaction;
  next: EditTransactionState;
  amountVnd: string;
  amountKrw: string;
  inputAmount: string;
};

export type DeletedTransactionEdit = {
  transaction: CalendarTransaction;
};
