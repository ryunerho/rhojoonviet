import type { CurrencyCode } from "@/lib/fx/currency";
import type { ExchangeRateStatus } from "@/lib/fx/exchange-rate";
import type { SpendingCategory } from "@/types/transactions";

export type CalendarTransaction = {
  id: string;
  spentDate: string;
  category: SpendingCategory;
  amountVnd: string;
  amountKrw: string;
  inputCurrency: CurrencyCode;
  inputAmount: string;
  vndToKrw: string;
  exchangeRateStatus: ExchangeRateStatus;
  memo: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CalendarMonthResponse = {
  transactions: CalendarTransaction[];
  monthTotalVnd: string;
  monthTotalKrw: string;
  supabaseConfigured: boolean;
};
