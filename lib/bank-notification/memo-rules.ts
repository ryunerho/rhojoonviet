import { MEMO_MAX_LENGTH, SPENDING_CATEGORIES, type SpendingCategory } from "@/types/transactions";

// 알림 메모 바꾸기 규칙 (Task 54).
// 카드 승인 알림의 가맹점 문구에 포함 문구가 있으면 지정한 메모로 바꾼다.
// 계좌 출금 알림은 금액 뒤 문구(잔액 안내 제외)에 같은 규칙을 적용한다 (Task 77).
// 규칙에 카테고리가 있으면 알림에 함께 저장해 입력 시트가 그 카테고리로 열린다 (Task 56).

export const MEMO_RULE_KEYWORD_MAX_LENGTH = 100;
export const MEMO_RULES_MAX_COUNT = 100;

export type BankMemoRule = {
  id: string;
  keyword: string;
  memo: string;
  /** null이면 입력 시트 기본값(식비)을 쓴다. */
  category: SpendingCategory | null;
};

export type BankMemoRulesResponse = {
  rules: BankMemoRule[];
  supabaseConfigured: boolean;
};

export type BankMemoRuleRow = {
  id: string;
  keyword: string;
  memo: string;
  category: string | null;
};

function normalizeText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

// 매칭용: 띄어쓰기까지 모두 지우고 대소문자를 무시한다 ("King Food" → "kingfood").
function foldCase(value: string) {
  return value.replace(/\s+/g, "").toLowerCase();
}

export type MemoRuleInputResult =
  | { ok: true; keyword: string; memo: string; category: SpendingCategory | null }
  | { ok: false; error: string };

export function isSpendingCategory(value: unknown): value is SpendingCategory {
  return typeof value === "string" && (SPENDING_CATEGORIES as readonly string[]).includes(value);
}

/** category를 보내지 않으면(undefined·null) 카테고리 지정 없음. 보냈다면 정해진 카테고리여야 한다. */
export function validateMemoRuleInput(keyword: unknown, memo: unknown, category?: unknown): MemoRuleInputResult {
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

  if (category !== undefined && category !== null && !isSpendingCategory(category)) {
    return { ok: false, error: "카테고리를 확인해 주세요." };
  }

  return { ok: true, keyword: cleanKeyword, memo: cleanMemo, category: category ?? null };
}

export type MemoRuleMatch = {
  memo: string;
  category: SpendingCategory | null;
};

type MemoRuleLike = { keyword: string; memo: string; category?: string | null };

/**
 * 문구에 포함 문구가 있는 첫 규칙의 메모·카테고리를 돌려준다(대소문자·공백 차이 무시).
 * rules는 만든 순서대로 넘긴다. 걸리는 규칙이 없으면 null.
 */
export function findMemoRule(text: string, rules: ReadonlyArray<MemoRuleLike>): MemoRuleMatch | null {
  const target = foldCase(text);

  if (!target) {
    return null;
  }

  for (const rule of rules) {
    const keyword = foldCase(rule.keyword);

    if (keyword && target.includes(keyword) && rule.memo) {
      return {
        memo: rule.memo.slice(0, MEMO_MAX_LENGTH),
        category: isSpendingCategory(rule.category) ? rule.category : null,
      };
    }
  }

  return null;
}

/** 카드 가맹점 문구용. 걸리는 규칙이 없으면 원래 문구와 카테고리 없음(null)을 돌려준다. */
export function applyMemoRules(merchant: string, rules: ReadonlyArray<MemoRuleLike>): MemoRuleMatch {
  return findMemoRule(merchant, rules) ?? { memo: merchant, category: null };
}

export function mapBankMemoRuleRow(row: BankMemoRuleRow): BankMemoRule {
  return {
    id: row.id,
    keyword: row.keyword,
    memo: row.memo,
    category: isSpendingCategory(row.category) ? row.category : null,
  };
}
