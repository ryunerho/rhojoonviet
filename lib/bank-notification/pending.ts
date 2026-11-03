import { isSpendingCategory } from "@/lib/bank-notification/memo-rules";
import type { SpendingCategory } from "@/types/transactions";

// 달력 탭 "분류 대기" 목록에 쓰는 알림 형태와 오류 코드 (Task 49).

export type BankNotificationKind = "card_approval" | "account_withdrawal" | "unparsed";

export type PendingBankNotification = {
  id: string;
  kind: BankNotificationKind;
  /** VND 정수 문자열. 해석 불가 알림은 금액을 추측하지 않으므로 null. */
  amountVnd: string | null;
  spentDate: string;
  memo: string;
  /** 메모 바꾸기 규칙이 정한 카테고리 (Task 56). null이면 입력 시트 기본값(식비). */
  category: SpendingCategory | null;
  receivedAt: string;
  rawText: string;
};

export type PendingBankNotificationsResponse = {
  notifications: PendingBankNotification[];
  supabaseConfigured: boolean;
};

export type BankNotificationRow = {
  id: string;
  kind: BankNotificationKind;
  amount_vnd: string | number | null;
  spent_date: string;
  memo: string | null;
  category?: string | null;
  received_at: string;
  raw_text: string;
};

/** 이미 등록·무시했거나 없는 알림. 화면은 이 코드를 받으면 목록을 다시 읽는다. */
export const BANK_NOTIFICATION_NOT_PENDING = "BANK_NOTIFICATION_NOT_PENDING";
export const BANK_NOTIFICATION_NOT_PENDING_MESSAGE = "이미 등록했거나 무시한 알림입니다.";

export const BANK_NOTIFICATION_KIND_LABELS: Record<BankNotificationKind, string> = {
  card_approval: "카드 결제",
  account_withdrawal: "계좌 출금",
  unparsed: "해석 불가",
};

export function mapBankNotificationRow(row: BankNotificationRow): PendingBankNotification {
  return {
    id: row.id,
    kind: row.kind,
    // numeric은 숫자로 올 수 있다. VND 정수라 문자열로 바꿔도 값이 바뀌지 않는다.
    amountVnd: row.amount_vnd === null ? null : row.amount_vnd.toString(),
    spentDate: row.spent_date,
    memo: row.memo ?? "",
    category: isSpendingCategory(row.category) ? row.category : null,
    receivedAt: row.received_at,
    rawText: row.raw_text,
  };
}

/** 거래 저장 중 알림 연결 때문에 난 DB 오류인지 판별한다. */
export function isBankNotificationLinkError(error: { code?: string; message?: string } | null | undefined) {
  if (!error) return false;

  // 트리거: 대기 상태가 아닌 알림에 연결하려 함.
  if (error.code === "P0001" && error.message?.includes("Bank notification is not pending")) return true;

  // 외래 키: 알림이 없음.
  return error.code === "23503" && Boolean(error.message?.includes("bank_notification"));
}
