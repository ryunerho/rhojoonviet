import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE_NAME, validateSessionToken } from "@/lib/auth/session";

export async function proxy(request: NextRequest) {
  const password = process.env.APP_ACCESS_PASSWORD;
  const secret = process.env.APP_SESSION_SECRET;
  const pathname = request.nextUrl.pathname;

  if (!password) {
    return NextResponse.next();
  }

  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  const session = request.cookies.get(SESSION_COOKIE_NAME)?.value;

  if (secret && await validateSessionToken(session, secret)) {
    return NextResponse.next();
  }

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  loginUrl.searchParams.set("next", `${pathname}${request.nextUrl.search}`);

  if (!secret) {
    loginUrl.searchParams.set("error", "config");
  }

  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|css|js|map|woff2?)$).*)",
  ],
};

function isPublicPath(pathname: string) {
  return pathname === "/login"
    || pathname === "/api/login"
    || pathname === "/api/logout"
    || pathname === "/manifest.webmanifest"
    || pathname.startsWith("/_next/")
    || pathname === "/favicon.ico";
}
