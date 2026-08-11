import { createMoneyIconResponse, setIconCacheHeaders } from "../icon-image";

export const runtime = "nodejs";

export function GET() {
  return setIconCacheHeaders(createMoneyIconResponse(512));
}
