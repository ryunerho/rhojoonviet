import type { CurrencyCode } from "@/lib/fx/currency";
import type { SpendingCategory } from "@/types/transactions";

export type CalendarTransaction = {
  id: string;
  spentDate: string;
  category: SpendingCategory;
  amountVnd: string;
  amountKrw: string;
  inputCurrency: CurrencyCode;
  inputAmount?: string;
  inputToKrw?: string | null;
  vndToKrw: string;
  memo: string | null;
};

export type CalendarMonthResponse = {
  transactions: CalendarTransaction[];
  supabaseConfigured: boolean;
};
