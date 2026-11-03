import { MEMO_MAX_LENGTH } from "@/types/transactions";

// 알림 메모 바꾸기 규칙 (Task 54).
// 카드 승인 알림의 가맹점 문구에 포함 문구가 있으면 지정한 메모로 바꾼다.

export const MEMO_RULE_KEYWORD_MAX_LENGTH = 100;
export const MEMO_RULES_MAX_COUNT = 100;

export type BankMemoRule = {
  id: string;
  keyword: string;
  memo: string;
};

export type BankMemoRulesResponse = {
  rules: BankMemoRule[];
  supabaseConfigured: boolean;
};

export type BankMemoRuleRow = {
  id: string;
  keyword: string;
  memo: string;
};

function normalizeText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function foldCase(value: string) {
  return normalizeText(value).toLowerCase();
}

export type MemoRuleInputResult =
  | { ok: true; keyword: string; memo: string }
  | { ok: false; error: string };

export function validateMemoRuleInput(keyword: unknown, memo: unknown): MemoRuleInputResult {
  if (typeof keyword !== "string" || typeof memo !== "string") {
    return { ok: false, error: "포함 문구와 메모를 확인해 주세요." };
  }

  const cleanKeyword = normalizeText(keyword);
  const cleanMemo = normalizeText(memo);

  if (!cleanKeyword) {
    return { ok: false, error: "포함 문구를 입력해 주세요." };
  }

  if (cleanKeyword.length > MEMO_RULE_KEYWORD_MAX_LENGTH) {
    return { ok: false, error: `포함 문구는 ${MEMO_RULE_KEYWORD_MAX_LENGTH}자까지 입력할 수 있습니다.` };
  }

  if (!cleanMemo) {
    return { ok: false, error: "바꿀 메모를 입력해 주세요." };
  }

  if (cleanMemo.length > MEMO_MAX_LENGTH) {
    return { ok: false, error: `메모는 ${MEMO_MAX_LENGTH}자까지 입력할 수 있습니다.` };
  }

  return { ok: true, keyword: cleanKeyword, memo: cleanMemo };
}

/**
 * 가맹점 문구에 포함 문구가 있는 첫 규칙의 메모를 돌려준다(대소문자·공백 차이 무시).
 * rules는 만든 순서대로 넘긴다. 걸리는 규칙이 없으면 원래 문구를 그대로 돌려준다.
 */
export function applyMemoRules(merchant: string, rules: ReadonlyArray<Pick<BankMemoRule, "keyword" | "memo">>) {
  const target = foldCase(merchant);

  for (const rule of rules) {
    const keyword = foldCase(rule.keyword);

    if (keyword && target.includes(keyword) && rule.memo) {
      return rule.memo.slice(0, MEMO_MAX_LENGTH);
    }
  }

  return merchant;
}

export function mapBankMemoRuleRow(row: BankMemoRuleRow): BankMemoRule {
  return { id: row.id, keyword: row.keyword, memo: row.memo };
}
