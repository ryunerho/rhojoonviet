import { createMoneyIconResponse, setIconCacheHeaders } from "../icon-image";

export const runtime = "edge";

export function GET() {
  return setIconCacheHeaders(createMoneyIconResponse(512));
}
