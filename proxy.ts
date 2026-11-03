import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE_NAME, validateSessionToken } from "@/lib/auth/session";
import { normalizeLoginNextPath } from "@/lib/auth/login-next";
import { isAllowedRequestOrigin } from "@/lib/auth/request-origin";

export async function proxy(request: NextRequest) {
  const password = process.env.APP_ACCESS_PASSWORD;
  const secret = process.env.APP_SESSION_SECRET;
  const pathname = request.nextUrl.pathname;

  if (isApiPath(pathname) && !isAllowedRequestOrigin(request)) {
    return NextResponse.json(
      { error: "같은 출처의 요청만 허용됩니다." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  // 단축어 접수 경로는 세션 대신 route가 전용 토큰을 검사한다.
  // 토큰 환경변수가 없으면 route가 모든 요청을 거부한다(fail-closed).
  if (isTokenAuthenticatedPath(pathname, request.method)) {
    return NextResponse.next();
  }

  if (process.env.NODE_ENV !== "production" && !password) {
    return NextResponse.next();
  }

  if (!password || !secret) {
    return configurationErrorResponse(request);
  }

  const session = request.cookies.get(SESSION_COOKIE_NAME)?.value;

  if (await validateSessionToken(session, secret)) {
    return NextResponse.next();
  }

  if (isApiPath(pathname)) {
    return NextResponse.json(
      { error: "로그인이 필요합니다." },
      {
        status: 401,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  loginUrl.searchParams.set("next", normalizeLoginNextPath(`${pathname}${request.nextUrl.search}`));

  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    "/api/:path*",
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|css|js|map|woff2?)$).*)",
  ],
};

function isApiPath(pathname: string) {
  return pathname === "/api" || pathname.startsWith("/api/");
}

function isPublicPath(pathname: string) {
  return pathname === "/login"
    || pathname === "/api/login"
    || pathname === "/api/logout"
    || pathname === "/manifest.webmanifest"
    || pathname.startsWith("/_next/")
    || pathname === "/favicon.ico";
}

function isTokenAuthenticatedPath(pathname: string, method: string) {
  return pathname === "/api/bank-notifications/intake" && method.toUpperCase() === "POST";
}

function configurationErrorResponse(request: NextRequest) {
  if (isApiPath(request.nextUrl.pathname)) {
    return NextResponse.json(
      { error: "운영 접근 제어가 설정되지 않았습니다." },
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  loginUrl.searchParams.set("error", "config");

  return NextResponse.redirect(loginUrl);
}
