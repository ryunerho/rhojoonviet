import { sanitizeIntegerInput } from "@/lib/fx/money";
import { MEMO_MAX_LENGTH } from "@/types/transactions";

// SOL VN(신한 베트남) 앱 알림 본문을 해석한다.
// 금액·소비일자·메모만 채우고, 카테고리는 사용자가 앱에서 고른다.
// ruleText는 Customize(메모 바꾸기) 규칙을 찾을 문구다. 카드는 가맹점, 계좌 출금은 금액 뒤 문구 (Task 77).
// 카드 승인은 옛 "날짜/시각/금액/가맹점," 형식과 새 "금액 … 가게/가맹점명 …" 형식을 모두 받는다 (Task 105, Task 124).

const BANK_NOTIFICATION_TIME_ZONE = "Asia/Ho_Chi_Minh";

export type BankNotificationKind = "card_approval" | "account_withdrawal";
export type BankNotificationIgnoredKind = "card_cancellation" | "account_deposit";

export type BankNotificationResult =
  | {
      status: "accepted";
      kind: BankNotificationKind;
      amountVnd: string;
      spentOn: string;
      memo: string;
      ruleText: string;
    }
  | { status: "ignored"; kind: BankNotificationIgnoredKind }
  | { status: "unparsed" }
  | { status: "invalid"; reason: "text" | "received_at" };

// 1,234,567 형식만 받는다(쉼표 자리가 틀리면 해석 불가). 최대 18자리.
const AMOUNT = String.raw`(\d{1,3}(?:,\d{3}){0,5})`;

const CARD_APPROVAL = new RegExp(
  String.raw`^Debit정상승인 .+?\(\*\*\d+\) \d{2}-\d{2}-\d{4}/\d{2}:\d{2}/${AMOUNT}/(.+),출금가능금액 [\d,]+\(VND\)$`,
);
// 2026-11-26부터 오는 항목 형식: "…(**01) tlrks 26-11-2026 15:33 금액 22,000 가게 .op*sample ride 출금가능금액 3,400,000(VND)".
// 시각 앞 항목 이름은 은행 표기("tlrks" → "시간")가 바뀔 수 있어 한 단어까지 이름과 상관없이 받는다.
// 2026-12-15부터 가맹점 항목 이름이 "가게"에서 "가맹점명"으로 바뀌었고 날짜/시각 사이가 "/"로 오는 경우도 있어 함께 받는다 (Task 105, Task 124).
const CARD_APPROVAL_LABELED = new RegExp(
  String.raw`^Debit정상승인 .+?\(\*\*\d+\) (?:\S+ )?\d{2}-\d{2}-\d{4}[ /]\d{2}:\d{2} 금액 ${AMOUNT} (?:가게|가맹점명?) (.+?),? ?출금가능금액 [\d,]+\(VND\)$`,
);
// 계좌 출금 금액은 앞부분(계좌번호·출금·VND 금액)만 보고 읽는다. 뒤의 잔액·참조코드·이체 설명은 형식이 제각각이다 (Task 76).
const ACCOUNT_WITHDRAWAL = new RegExp(String.raw`^계좌번호 \*\*\d+ 출금- VND ${AMOUNT}\.(?: |$)`);
// 금액 뒤 문구에서 은행이 붙이는 잔액 안내는 규칙 대상에서 뺀다(잔액 숫자에 규칙이 걸리지 않게) (Task 77).
const WITHDRAWAL_BALANCE = /^사용 가능한 잔액\. VND [\d,]+\.(?: |$)/;
const CARD_CANCELLATION = /^Debit승인취소 /;
const ACCOUNT_DEPOSIT = /^계좌번호 \*\*\d+ 입금 ?\+/;

// 시간대가 없는 시각은 기기 설정에 따라 날짜가 달라지므로 받지 않는다.
const RECEIVED_AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;

const vietnamDateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: BANK_NOTIFICATION_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function toVietnamDate(receivedAt: unknown): string | null {
  if (typeof receivedAt !== "string" || !RECEIVED_AT.test(receivedAt)) {
    return null;
  }

  // Date는 2026-02-31 같은 날짜를 3월로 넘겨 버리므로 날짜·시각 숫자를 먼저 확인한다.
  const [, year, month, day, hour, minute] = receivedAt.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/)!.map(Number);
  const calendar = new Date(Date.UTC(year, month - 1, day));

  if (
    calendar.getUTCFullYear() !== year ||
    calendar.getUTCMonth() !== month - 1 ||
    calendar.getUTCDate() !== day ||
    hour > 23 ||
    minute > 59
  ) {
    return null;
  }

  const instant = new Date(receivedAt);

  if (Number.isNaN(instant.getTime())) {
    return null;
  }

  return vietnamDateFormat.format(instant);
}

// 알림은 줄바꿈·연속 공백이 섞여 올 수 있다. 저장·중복 판단도 이 값으로 한다.
export function normalizeBankNotificationText(text: string) {
  return text.replace(/\s+/g, " ").trim();
}

function parseAmount(value: string) {
  const amount = sanitizeIntegerInput(value);

  return amount && amount !== "0" ? amount : null;
}

export function parseBankNotification(text: unknown, receivedAt: unknown): BankNotificationResult {
  if (typeof text !== "string") {
    return { status: "invalid", reason: "text" };
  }

  const body = normalizeBankNotificationText(text);

  if (!body) {
    return { status: "invalid", reason: "text" };
  }

  const spentOn = toVietnamDate(receivedAt);

  if (!spentOn) {
    return { status: "invalid", reason: "received_at" };
  }

  if (CARD_CANCELLATION.test(body)) {
    return { status: "ignored", kind: "card_cancellation" };
  }

  if (ACCOUNT_DEPOSIT.test(body)) {
    return { status: "ignored", kind: "account_deposit" };
  }

  const card = body.match(CARD_APPROVAL) ?? body.match(CARD_APPROVAL_LABELED);

  if (card) {
    const amountVnd = parseAmount(card[1]);
    const memo = card[2].trim().slice(0, MEMO_MAX_LENGTH);

    return amountVnd && memo
      ? { status: "accepted", kind: "card_approval", amountVnd, spentOn, memo, ruleText: memo }
      : { status: "unparsed" };
  }

  const withdrawal = body.match(ACCOUNT_WITHDRAWAL);

  if (withdrawal) {
    const amountVnd = parseAmount(withdrawal[1]);
    const ruleText = body.slice(withdrawal[0].length).replace(WITHDRAWAL_BALANCE, "").trim();

    // 메모는 비운다. 규칙에 걸리면 접수 경로가 규칙의 메모로 채운다.
    return amountVnd
      ? { status: "accepted", kind: "account_withdrawal", amountVnd, spentOn, memo: "", ruleText }
      : { status: "unparsed" };
  }

  return { status: "unparsed" };
}
