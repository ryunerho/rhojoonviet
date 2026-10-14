import type { CurrencyCode } from "@/lib/fx/currency";
import type { ExchangeRateStatus } from "@/lib/fx/exchange-rate";

export const SPENDING_CATEGORIES = ["식비", "생활", "유흥", "깨비", "주거", "기타"] as const;

export type SpendingCategory = (typeof SPENDING_CATEGORIES)[number];

export type TransactionDraft = {
  clientTransactionId?: string;
  spentDate: string;
  category: SpendingCategory;
  amountVnd: string;
  amountKrw: string;
  inputCurrency: CurrencyCode;
  inputAmount: string;
  inputToKrw: string;
  vndToKrw: string;
  exchangeRateStatus: ExchangeRateStatus;
  memo: string | null;
};

export type OfflineTransactionDraft = {
  clientTransactionId: string;
  spentDate: string;
  category: SpendingCategory;
  inputCurrency: CurrencyCode;
  inputAmount: string;
  memo: string | null;
  queuedAt: string;
};

export type OfflineTransactionSyncResult = {
  clientTransactionId: string;
  status: "saved" | "already_saved";
};
