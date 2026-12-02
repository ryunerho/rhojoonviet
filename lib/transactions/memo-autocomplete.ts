// 소비 입력·수정 메모 자동완성 도메인 로직 (Task 113, Task 114).
// 기존 거래의 고유 메모·대표 카테고리 집계, 한글 자모 조합 중 깜빡임 없는 매칭, 정렬, 낙관적 캐시 갱신을 담당한다.

import { SPENDING_CATEGORIES, type SpendingCategory } from "@/types/transactions";

export type MemoSuggestion = {
  memo: string;
  count: number;
  lastUsedDate: string;
  /** 이 메모에서 가장 자주 쓴 카테고리(동률이면 가장 최근 사용). */
  category?: SpendingCategory;
};

export type MemoSuggestionRow = {
  memo: string | null;
  spent_date: string;
  category?: string | null;
};

export type MemoSuggestionsResponse = {
  suggestions: MemoSuggestion[];
  supabaseConfigured: boolean;
};

export function isSpendingCategory(value: unknown): value is SpendingCategory {
  return typeof value === "string" && (SPENDING_CATEGORIES as readonly string[]).includes(value);
}

export const DEFAULT_MEMO_SUGGESTION_LIMIT = 6;

const HANGUL_SYLLABLE_START = 0xac00;
const HANGUL_SYLLABLE_END = 0xd7a3;

const CHOSEONG = [
  "ㄱ", "ㄲ", "ㄴ", "ㄷ", "ㄸ", "ㄹ", "ㅁ", "ㅂ", "ㅃ",
  "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅉ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ",
] as const;

const JUNGSEONG = [
  "ㅏ", "ㅐ", "ㅑ", "ㅒ", "ㅓ", "ㅔ", "ㅕ", "ㅖ",
  "ㅗ", "ㅘ", "ㅙ", "ㅚ", "ㅛ", "ㅜ", "ㅝ", "ㅞ", "ㅟ",
  "ㅠ", "ㅡ", "ㅢ", "ㅣ",
] as const;

const JONGSEONG = [
  "", "ㄱ", "ㄲ", "ㄳ", "ㄴ", "ㄵ", "ㄶ", "ㄷ", "ㄹ",
  "ㄺ", "ㄻ", "ㄼ", "ㄽ", "ㄾ", "ㄿ", "ㅀ", "ㅁ", "ㅂ",
  "ㅄ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ",
] as const;

// 복합 모음·겹받침은 입력 중간 단계(예: '편으' → '편의', '달ㄱ' → '닭')가 접두어로 이어지게 펼친다.
const COMPOUND_JAMO: Readonly<Record<string, string>> = {
  ㅘ: "ㅗㅏ",
  ㅙ: "ㅗㅐ",
  ㅚ: "ㅗㅣ",
  ㅝ: "ㅜㅓ",
  ㅞ: "ㅜㅔ",
  ㅟ: "ㅜㅣ",
  ㅢ: "ㅡㅣ",
  ㄳ: "ㄱㅅ",
  ㄵ: "ㄴㅈ",
  ㄶ: "ㄴㅎ",
  ㄺ: "ㄹㄱ",
  ㄻ: "ㄹㅁ",
  ㄼ: "ㄹㅂ",
  ㄽ: "ㄹㅅ",
  ㄾ: "ㄹㅌ",
  ㄿ: "ㄹㅍ",
  ㅀ: "ㄹㅎ",
  ㅄ: "ㅂㅅ",
};

function expandJamo(character: string) {
  return COMPOUND_JAMO[character] ?? character;
}

/**
 * 한글 음절과 복합 자모를 입력 순서의 기본 자모 문자열로 펼친다.
 * 예: "편의점" → "ㅍㅕㄴㅇㅡㅣㅈㅓㅁ", "편으" → "ㅍㅕㄴㅇㅡ" (접두어 일치 유지).
 */
export function decomposeHangulJamo(text: string): string {
  let result = "";

  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);

    if (code >= HANGUL_SYLLABLE_START && code <= HANGUL_SYLLABLE_END) {
      const offset = code - HANGUL_SYLLABLE_START;
      const cho = CHOSEONG[Math.floor(offset / 588)];
      const jung = JUNGSEONG[Math.floor((offset % 588) / 28)];
      const jong = JONGSEONG[offset % 28];

      result += cho;
      result += expandJamo(jung);
      if (jong) {
        result += expandJamo(jong);
      }
      continue;
    }

    const character = text[index];
    result += expandJamo(character);
  }

  return result;
}

/** 사용 횟수 내림차순 → 최근 사용일 내림차순 → 가나다순. */
export function compareMemoSuggestions(left: MemoSuggestion, right: MemoSuggestion): number {
  if (left.count !== right.count) {
    return right.count - left.count;
  }

  if (left.lastUsedDate !== right.lastUsedDate) {
    return right.lastUsedDate.localeCompare(left.lastUsedDate);
  }

  return left.memo.localeCompare(right.memo, "ko");
}

type CategoryStat = {
  count: number;
  lastUsedDate: string;
};

function pickRepresentativeCategory(stats: Map<SpendingCategory, CategoryStat>): SpendingCategory | undefined {
  let bestCategory: SpendingCategory | undefined;
  let bestStat: CategoryStat | undefined;

  for (const [category, stat] of stats) {
    if (!bestStat || !bestCategory) {
      bestCategory = category;
      bestStat = stat;
      continue;
    }

    if (stat.count !== bestStat.count) {
      if (stat.count > bestStat.count) {
        bestCategory = category;
        bestStat = stat;
      }
      continue;
    }

    if (stat.lastUsedDate !== bestStat.lastUsedDate) {
      if (stat.lastUsedDate > bestStat.lastUsedDate) {
        bestCategory = category;
        bestStat = stat;
      }
      continue;
    }

    if (SPENDING_CATEGORIES.indexOf(category) < SPENDING_CATEGORIES.indexOf(bestCategory)) {
      bestCategory = category;
      bestStat = stat;
    }
  }

  return bestCategory;
}

/**
 * 거래 행 목록에서 고유 메모와 대표 카테고리를 집계한다.
 * - 앞뒤 공백을 제거하고 빈 메모는 제외한다.
 * - 대소문자만 다른 메모는 하나로 합치고, 가장 최근 거래의 표기를 대표로 쓴다.
 * - 대표 카테고리는 해당 메모에서 가장 자주 쓴 카테고리(동률이면 가장 최근 사용일)를 고른다.
 */
export function aggregateMemoSuggestions(rows: MemoSuggestionRow[]): MemoSuggestion[] {
  const byKey = new Map<string, {
    memo: string;
    count: number;
    lastUsedDate: string;
    categoryStats: Map<SpendingCategory, CategoryStat>;
  }>();

  for (const row of rows) {
    const trimmed = row.memo?.trim() ?? "";
    if (!trimmed) {
      continue;
    }

    const key = trimmed.toLowerCase();
    let entry = byKey.get(key);

    if (!entry) {
      entry = {
        memo: trimmed,
        count: 1,
        lastUsedDate: row.spent_date,
        categoryStats: new Map<SpendingCategory, CategoryStat>(),
      };
      byKey.set(key, entry);
    } else {
      entry.count += 1;
      if (row.spent_date >= entry.lastUsedDate) {
        entry.lastUsedDate = row.spent_date;
        entry.memo = trimmed;
      }
    }

    if (isSpendingCategory(row.category)) {
      const stat = entry.categoryStats.get(row.category);
      if (!stat) {
        entry.categoryStats.set(row.category, { count: 1, lastUsedDate: row.spent_date });
      } else {
        stat.count += 1;
        if (row.spent_date >= stat.lastUsedDate) {
          stat.lastUsedDate = row.spent_date;
        }
      }
    }
  }

  return Array.from(byKey.values(), ({ memo, count, lastUsedDate, categoryStats }) => {
    const category = pickRepresentativeCategory(categoryStats);
    return {
      memo,
      count,
      lastUsedDate,
      ...(category ? { category } : {}),
    };
  }).sort(compareMemoSuggestions);
}

/**
 * 입력값에 맞는 추천 메모를 최대 limit개 돌려준다.
 * - 빈 입력이면 추천하지 않는다.
 * - 입력값과 완전히 같은 메모는 제외하되, 하위/확장 메모('편의점' → '편의점-세븐일레븐')는 유지한다.
 * - 정렬: 일반 접두어 일치 → 한글 자모 접두어 일치 → 중간 포함 일치, 같은 등급 안에서는 빈도→최근일→가나다순.
 */
export function filterMemoSuggestions(
  suggestions: MemoSuggestion[],
  query: string,
  limit = DEFAULT_MEMO_SUGGESTION_LIMIT,
): MemoSuggestion[] {
  const trimmedQuery = query.trim();

  if (!trimmedQuery || limit <= 0 || suggestions.length === 0) {
    return [];
  }

  const queryLower = trimmedQuery.toLowerCase();
  const queryJamo = decomposeHangulJamo(queryLower);
  const matches: { item: MemoSuggestion; tier: 0 | 1 | 2 }[] = [];

  for (const item of suggestions) {
    if (item.memo === trimmedQuery) {
      continue;
    }

    const memoLower = item.memo.toLowerCase();

    if (memoLower.startsWith(queryLower)) {
      matches.push({ item, tier: 0 });
    } else if (decomposeHangulJamo(memoLower).startsWith(queryJamo)) {
      matches.push({ item, tier: 1 });
    } else if (memoLower.includes(queryLower)) {
      matches.push({ item, tier: 2 });
    }
  }

  matches.sort((left, right) => (
    left.tier !== right.tier
      ? left.tier - right.tier
      : compareMemoSuggestions(left.item, right.item)
  ));

  return matches.slice(0, limit).map((entry) => entry.item);
}

/** 새 거래 저장 직후 캐시된 추천 목록에 메모와 카테고리를 즉시 반영한다. */
export function recordMemoSuggestion(
  suggestions: MemoSuggestion[],
  memo: string | null | undefined,
  spentDate: string,
  category?: SpendingCategory,
): MemoSuggestion[] {
  const trimmed = memo?.trim() ?? "";

  if (!trimmed) {
    return suggestions;
  }

  const validCategory = isSpendingCategory(category) ? category : undefined;
  const key = trimmed.toLowerCase();
  let matched = false;

  const updated = suggestions.map((item) => {
    if (item.memo.toLowerCase() !== key) {
      return item;
    }

    matched = true;
    const isLatest = spentDate >= item.lastUsedDate;
    const nextCategory = item.category ?? validCategory;

    return {
      memo: isLatest ? trimmed : item.memo,
      count: item.count + 1,
      lastUsedDate: isLatest ? spentDate : item.lastUsedDate,
      ...(nextCategory ? { category: nextCategory } : {}),
    };
  });

  if (!matched) {
    updated.push({
      memo: trimmed,
      count: 1,
      lastUsedDate: spentDate,
      ...(validCategory ? { category: validCategory } : {}),
    });
  }

  return updated.sort(compareMemoSuggestions);
}

/** 일반 부분 일치 구간(시작·끝 인덱스)을 돌려준다. 자모 전용 일치면 null. */
export function findMemoHighlightRange(memo: string, query: string): { start: number; end: number } | null {
  const trimmed = query.trim();

  if (!trimmed) {
    return null;
  }

  const start = memo.toLowerCase().indexOf(trimmed.toLowerCase());
  if (start < 0) {
    return null;
  }

  return { start, end: start + trimmed.length };
}
