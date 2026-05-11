import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const password = process.env.APP_ACCESS_PASSWORD;

  if (!password) {
    return NextResponse.next();
  }

  if (isAuthorized(request, password)) {
    return NextResponse.next();
  }

  return new NextResponse("인증이 필요합니다.", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="rhojoonviet"',
      "Cache-Control": "no-store",
    },
  });
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|css|js|map|woff2?)$).*)",
  ],
};

function isAuthorized(request: NextRequest, password: string) {
  const header = request.headers.get("authorization");

  if (!header?.startsWith("Basic ")) {
    return false;
  }

  const credentials = decodeBasicAuth(header);

  if (!credentials) {
    return false;
  }

  const separatorIndex = credentials.indexOf(":");

  if (separatorIndex === -1) {
    return false;
  }

  return credentials.slice(separatorIndex + 1) === password;
}

function decodeBasicAuth(header: string) {
  try {
    return atob(header.slice("Basic ".length));
  } catch {
    return null;
  }
}
