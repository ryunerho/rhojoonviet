import "server-only";

import { NextResponse } from "next/server";

import { isUuid } from "@/lib/validation/input";

const SUPABASE_NOT_CONFIGURED_MESSAGE = "Supabase 환경변수가 설정되지 않았습니다.";

export function jsonOk<T>(body: T, init?: ResponseInit) {
  return NextResponse.json(body, init);
}

export function jsonNoStore<T>(body: T, init?: ResponseInit) {
  const headers = new Headers(init?.headers);

  headers.set("Cache-Control", "no-store");

  return NextResponse.json(body, { ...init, headers });
}

export function jsonCreated<T>(body: T) {
  return NextResponse.json(body, { status: 201 });
}

export function jsonError(message: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json(
    {
      error: message,
      ...extra,
    },
    { status },
  );
}

export function badRequest(message: string, extra?: Record<string, unknown>) {
  return jsonError(message, 400, extra);
}

export function invalidRequestFormat() {
  return badRequest("요청 형식을 확인해 주세요.");
}

export function unauthorized(message: string) {
  return jsonError(message, 401);
}

export function notFound(message: string) {
  return jsonError(message, 404);
}

export function serviceUnavailable(message = SUPABASE_NOT_CONFIGURED_MESSAGE) {
  return jsonError(message, 503);
}

export function internalServerError(message: string, error: unknown, status = 500) {
  console.error(message, error);

  return jsonError(message, status);
}

// [id] 경로 매개변수가 UUID가 아니면 400 응답을, 맞으면 null을 돌려준다.
export function invalidIdResponse(id: string, message: string) {
  return isUuid(id) ? null : badRequest(message);
}
