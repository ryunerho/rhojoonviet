import type { PendingBankNotification } from "@/lib/bank-notification/pending";
import type { ExchangeRateStatus } from "@/lib/fx/exchange-rate";
import { buildTransactionRecordAmounts } from "@/lib/transactions/transaction-record";
import type { SpendingCategory, TransactionDraft } from "@/types/transactions";

// 분류 대기 "바로 등록" (Task 78).
// Customize 규칙이 카테고리까지 정한 알림은 시트를 열지 않고 그 값 그대로 저장한다.
// 저장 값은 입력 시트(use-spending-form)에서 VND 고정으로 저장할 때와 같다.

export type QuickRegistrableBankNotification = PendingBankNotification & {
  amountVnd: string;
  category: SpendingCategory;
};

export function canQuickRegisterBankNotification(
  notification: PendingBankNotification,
): notification is QuickRegistrableBankNotification {
  return notification.kind !== "unparsed"
    && typeof notification.amountVnd === "string"
    && /^[1-9]\d*$/.test(notification.amountVnd)
    && notification.category !== null;
}

type QuickRegisterRate = {
  vndToKrw: string | undefined;
  rateStatus: ExchangeRateStatus;
  clientTransactionId?: string;
};

/** 환율이 없거나 환산할 수 없으면 null(저장하지 않는다). */
export function buildQuickRegisterDraft(
  notification: QuickRegistrableBankNotification,
  { vndToKrw, rateStatus, clientTransactionId }: QuickRegisterRate,
): TransactionDraft | null {
  if (!vndToKrw) return null;

  // 환산할 수 없거나 반올림해 0원이 되면 null.
  const amounts = buildTransactionRecordAmounts({
    inputCurrency: "VND",
    inputAmount: notification.amountVnd,
    inputToKrw: vndToKrw,
    vndToKrw,
  });

  if (!amounts) return null;

  return {
    ...(clientTransactionId ? { clientTransactionId } : {}),
    spentDate: notification.spentDate,
    category: notification.category,
    ...amounts,
    exchangeRateStatus: rateStatus,
    memo: notification.memo.trim() || null,
    bankNotificationId: notification.id,
  };
}
