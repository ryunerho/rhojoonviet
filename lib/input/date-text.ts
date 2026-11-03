// 날짜 글자칸 입력 처리 (Task 52). 표시·입력 형식은 기기 언어와 관계없이 yyyy-mm-dd다.

export const DATE_TEXT_PLACEHOLDER = "yyyy-mm-dd";

/** 입력한 글자에서 숫자만 남겨 yyyy-mm-dd 모양으로 하이픈을 넣는다(최대 8자리). */
export function formatDateTextInput(text: string) {
  const digits = text.replace(/\D/g, "").slice(0, 8);

  if (digits.length <= 4) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
}

/** 실제로 있는 날짜인지 확인한다(2026-02-31 같은 값은 거부). */
export function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/**
 * 글자칸 값을 반영할 날짜로 바꾼다. 빈 칸은 "", 완성된 올바른 날짜는 그 날짜,
 * 미완성·없는 날짜·범위 밖이면 null(반영하지 않음).
 */
export function parseDateText(text: string, min?: string, max?: string): string | null {
  if (text === "") return "";
  if (!isCalendarDate(text)) return null;
  // yyyy-mm-dd는 글자 비교가 날짜 비교와 같다.
  if (min && text < min) return null;
  if (max && text > max) return null;
  return text;
}
