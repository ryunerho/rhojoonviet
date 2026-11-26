// 계좌 잔고 금액 규칙 (Task 106, 107). 잔고·입금은 항상 VND 정수다.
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

/** 잔고 표시: "3,500,000 VND". 음수(지출이 잔고보다 큼)도 그대로 보인다. 단위는 선택 통화와 상관없이 VND(D-030). */
export function formatAccountBalance(amountVnd: string) {
  return `${formatIntegerString(amountVnd)} VND`;
}

/** [−] 저장: 현재 잔고 − 뺄 금액. 결과가 음수면 null(기준 잔고는 0 이상만 저장된다). */
export function subtractAccountBalance(currentVnd: string, amountVnd: string): string | null {
  const next = BigInt(currentVnd) - BigInt(amountVnd);
  return next < BigInt(0) ? null : next.toString();
}

export type BalanceEditMode = "set" | "add" | "subtract";

export type BalanceEditFields = { balance: string; initialBalance: string; plus: string; minus: string; configured: boolean };

/**
 * 금액수정 창의 세 칸(잔고 / + / −) 중 어떤 칸으로 저장하는지와 칸별 입력 가능 여부 (Task 107).
 * 한 칸에 입력하면 나머지 두 칸은 입력할 수 없다. 잔고 칸은 처음 값에서 바뀌었을 때 "입력함"으로 본다.
 * 잔고가 아직 없으면(미설정) +/−는 쓸 수 없다.
 */
export function resolveBalanceEdit({ balance, initialBalance, plus, minus, configured }: BalanceEditFields) {
  const hasPlus = plus.trim() !== "";
  const hasMinus = minus.trim() !== "";
  const balanceChanged = balance !== initialBalance;
  const mode: BalanceEditMode = hasPlus ? "add" : hasMinus ? "subtract" : "set";
  return {
    mode,
    balanceDisabled: hasPlus || hasMinus,
    plusDisabled: !configured || hasMinus || balanceChanged,
    minusDisabled: !configured || hasPlus || balanceChanged,
  };
}

/** DB numeric(문자열·숫자)을 정수 문자열로 바꾼다. 소수점 이하가 오면 버린다(numeric(22,0)이라 실제로는 없다). */
export function toAccountBalanceString(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return String(Math.trunc(value));
  if (typeof value !== "string") return null;
  const match = /^(-?\d+)(?:\.\d+)?$/.exec(value.trim());
  return match ? match[1] : null;
}
