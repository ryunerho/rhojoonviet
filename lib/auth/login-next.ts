const LOGIN_NEXT_BASE = "https://login-next.invalid";
const MAX_NEXT_LENGTH = 4096;
const MAX_DECODE_PASSES = 8;

// The application lives at /. Query parameters select its five existing tabs.
// Inspect encoded characters without returning decoded query/fragment data.
export function normalizeLoginNextPath(value: unknown): string {
  const next = Array.isArray(value) ? value[0] : value;

  if (typeof next !== "string" || !next || next.length > MAX_NEXT_LENGTH) {
    return "/";
  }

  const boundary = next.search(/[?#]/);
  const pathname = boundary < 0 ? next : next.slice(0, boundary);

  if (pathname !== "/" || hasUnsafeCharacters(next)) {
    return "/";
  }

  let inspected = next;

  for (let pass = 0; pass <= MAX_DECODE_PASSES; pass += 1) {
    if (hasUnsafeCharacters(inspected) || /%c2%(?:8[0-9a-f]|9[0-9a-f])/i.test(inspected)) {
      return "/";
    }

    const decoded = inspected.replace(/%([0-7][0-9a-f])/gi, (_, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)));

    if (decoded === inspected) {
      break;
    }

    if (pass === MAX_DECODE_PASSES) {
      return "/";
    }

    inspected = decoded;
  }

  try {
    const target = new URL(next, LOGIN_NEXT_BASE);

    if (target.origin !== LOGIN_NEXT_BASE || target.pathname !== "/") {
      return "/";
    }

    const normalized = `${target.pathname}${target.search}${target.hash}`;
    return normalized.length <= MAX_NEXT_LENGTH ? normalized : "/";
  } catch {
    return "/";
  }
}

function hasUnsafeCharacters(value: string) {
  return Array.from(value).some((character) => {
    const code = character.charCodeAt(0);
    return character === "\\" || code <= 0x1f || (code >= 0x7f && code <= 0x9f);
  });
}
