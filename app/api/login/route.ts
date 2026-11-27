import { invalidRequestFormat, jsonError, jsonOk, unauthorized } from "@/lib/api/errors";
import {
  createSessionToken,
  getSessionMaxAgeSeconds,
  SESSION_COOKIE_NAME,
} from "@/lib/auth/session";
import {
  checkLoginRateLimit,
  clearLoginFailures,
  getLoginClientKey,
  recordLoginFailure,
} from "@/lib/auth/login-rate-limit";
import { passwordsMatch } from "@/lib/auth/password";
import { readJsonObject } from "@/lib/validation/input";

type LoginRequest = {
  password?: string;
};

export async function POST(request: Request) {
  const startedAt = Date.now();
  const accessPassword = process.env.APP_ACCESS_PASSWORD;

  if (!accessPassword) {
    return process.env.NODE_ENV === "production"
      ? jsonError("운영 접근 제어가 설정되지 않았습니다.", 503)
      : jsonOk({ ok: true });
  }

  const sessionSecret = process.env.APP_SESSION_SECRET;

  if (!sessionSecret) {
    return jsonError("APP_SESSION_SECRET 환경변수를 설정해 주세요.", 500);
  }

  const clientKey = getLoginClientKey(request);
  const rateLimit = checkLoginRateLimit(clientKey);

  if (!rateLimit.allowed) {
    const response = jsonError("로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.", 429);
    response.headers.set("Retry-After", String(rateLimit.retryAfterSeconds));
    response.headers.set("Cache-Control", "no-store");
    return response;
  }

  const body = await readJsonObject<LoginRequest>(request);

  if (!body) {
    recordLoginFailure(clientKey);
    await waitForMinimumResponseTime(startedAt);
    return invalidRequestFormat();
  }

  if (typeof body.password !== "string" || !passwordsMatch(body.password, accessPassword)) {
    recordLoginFailure(clientKey);
    await waitForMinimumResponseTime(startedAt);
    return unauthorized("비밀번호가 올바르지 않습니다.");
  }

  clearLoginFailures(clientKey);
  const maxAge = getSessionMaxAgeSeconds();
  const token = await createSessionToken(sessionSecret, maxAge);
  const response = jsonOk({ ok: true });

  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  });
  response.headers.set("Cache-Control", "no-store");

  return response;
}

async function waitForMinimumResponseTime(startedAt: number) {
  const remainingMs = 250 - (Date.now() - startedAt);

  if (remainingMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, remainingMs));
  }
}
