import type { CurrencyCode } from "@/lib/fx/currency";
import type { ExchangeRateStatus } from "@/lib/fx/exchange-rate";

export const SPENDING_CATEGORIES = ["식비", "생활", "유흥", "깨비", "주거", "기타"] as const;

export type SpendingCategory = (typeof SPENDING_CATEGORIES)[number];

/** 입력창의 메모 최대 글자 수. 2026-10-19 백업 기준 기존 메모 최장 26자. */
export const MEMO_MAX_LENGTH = 200;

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
  /** 분류 대기 알림에서 등록할 때만. 오프라인 보관함에는 넣지 않는다. */
  bankNotificationId?: string;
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
