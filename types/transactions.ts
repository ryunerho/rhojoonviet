import type { CurrencyCode } from "@/lib/fx/currency";
import type { ExchangeRateStatus } from "@/lib/fx/exchange-rate";

export const SPENDING_CATEGORIES = ["식비", "생활", "유흥", "깨비", "주거", "기타"] as const;

export type SpendingCategory = (typeof SPENDING_CATEGORIES)[number];

export type TransactionDraft = {
  spentDate: string;
  category: SpendingCategory;
  amountVnd: string;
  amountKrw: string;
  inputCurrency: CurrencyCode;
  inputAmount: string;
  vndToKrw: string;
  exchangeRateStatus: ExchangeRateStatus;
  memo: string | null;
};
