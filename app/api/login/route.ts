import { jsonError, jsonOk, unauthorized } from "@/lib/api/errors";
import {
  createSessionToken,
  getSessionMaxAgeSeconds,
  SESSION_COOKIE_NAME,
} from "@/lib/auth/session";

type LoginRequest = {
  password?: string;
};

export async function POST(request: Request) {
  const accessPassword = process.env.APP_ACCESS_PASSWORD;

  if (!accessPassword) {
    return jsonOk({ ok: true });
  }

  const sessionSecret = process.env.APP_SESSION_SECRET;

  if (!sessionSecret) {
    return jsonError("APP_SESSION_SECRET 환경변수를 설정해 주세요.", 500);
  }

  const body = (await request.json()) as LoginRequest;

  if (body.password !== accessPassword) {
    return unauthorized("비밀번호가 올바르지 않습니다.");
  }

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

  return response;
}
