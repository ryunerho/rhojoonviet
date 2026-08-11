import { jsonOk } from "@/lib/api/errors";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";

export async function POST() {
  const response = jsonOk({ ok: true });

  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Clear-Site-Data", '"cache"');

  return response;
}
