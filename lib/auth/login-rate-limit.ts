import "server-only";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;
const MAX_TRACKED_CLIENTS = 2_000;

type AttemptState = {
  failures: number;
  resetAt: number;
};

const attempts = new Map<string, AttemptState>();

export function getLoginClientKey(request: Request) {
  const forwardedFor = request.headers.get("x-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();

  return (forwardedFor || realIp || "unknown").slice(0, 128);
}

export function checkLoginRateLimit(clientKey: string, now = Date.now()) {
  cleanupExpiredAttempts(now);
  const state = attempts.get(clientKey);

  if (!state || state.resetAt <= now || state.failures < MAX_FAILURES) {
    return {
      allowed: true,
      retryAfterSeconds: 0,
    };
  }

  return {
    allowed: false,
    retryAfterSeconds: Math.max(1, Math.ceil((state.resetAt - now) / 1000)),
  };
}

export function recordLoginFailure(clientKey: string, now = Date.now()) {
  const current = attempts.get(clientKey);

  if (!current || current.resetAt <= now) {
    attempts.set(clientKey, {
      failures: 1,
      resetAt: now + WINDOW_MS,
    });
    return;
  }

  current.failures += 1;
}

export function clearLoginFailures(clientKey: string) {
  attempts.delete(clientKey);
}

function cleanupExpiredAttempts(now: number) {
  if (attempts.size < MAX_TRACKED_CLIENTS) {
    return;
  }

  for (const [clientKey, state] of attempts) {
    if (state.resetAt <= now) {
      attempts.delete(clientKey);
    }
  }

  if (attempts.size >= MAX_TRACKED_CLIENTS) {
    const oldestClient = attempts.keys().next().value;

    if (oldestClient) {
      attempts.delete(oldestClient);
    }
  }
}
