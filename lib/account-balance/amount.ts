// 계좌 잔고 금액 규칙 (Task 106). 잔고·입금은 항상 VND 정수다.
import { formatIntegerString } from "@/lib/fx/money";

export type AccountBalanceAmountKind = "balance" | "deposit";

/**
 * 화면·API 입력을 VND 정수 문자열로 정리한다. 형식이 틀리면 null.
 * - 콤마·앞뒤 공백 허용. 소수·음수·부호·문자는 거부.
 * - 잔고(금액수정)는 0 이상, 입금은 1 이상. 최대 18자리.
 */
export function parseAccountBalanceAmount(value: unknown, kind: AccountBalanceAmountKind): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().replace(/,/g, "");
  if (!/^\d{1,18}$/.test(normalized)) return null;
  const digits = normalized.replace(/^0+(?=\d)/, "");
  if (kind === "deposit" && digits === "0") return null;
  return digits;
}

/** 잔고 표시: "3,500,000 동". 음수(지출이 잔고보다 큼)도 그대로 보인다. */
export function formatAccountBalance(amountVnd: string) {
  return `${formatIntegerString(amountVnd)} 동`;
}

/** DB numeric(문자열·숫자)을 정수 문자열로 바꾼다. 소수점 이하가 오면 버린다(numeric(22,0)이라 실제로는 없다). */
export function toAccountBalanceString(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return String(Math.trunc(value));
  if (typeof value !== "string") return null;
  const match = /^(-?\d+)(?:\.\d+)?$/.exec(value.trim());
  return match ? match[1] : null;
}
