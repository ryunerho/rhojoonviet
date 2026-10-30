import { MEMO_MAX_LENGTH } from "@/types/transactions";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

// 화면 입력칸(maxLength)과 같은 기준(UTF-16 길이)으로 센다.
export function validateMemo(memo: unknown) {
  if (memo === null || memo === undefined) {
    return null;
  }

  if (typeof memo !== "string") {
    return "메모 형식을 확인해 주세요.";
  }

  if (memo.length > MEMO_MAX_LENGTH) {
    return `메모는 ${MEMO_MAX_LENGTH}자까지 입력할 수 있습니다.`;
  }

  return null;
}

// 깨진 JSON이나 객체가 아닌 본문(null, 배열, 숫자)은 null을 돌려준다. 호출한 쪽은 400으로 응답한다.
export async function readJsonObject<T extends object>(request: Request): Promise<Partial<T> | null> {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return null;
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return null;
  }

  return body as Partial<T>;
}
