import { internalServerError, jsonOk } from "@/lib/api/errors";
import { getCurrentExchangeRates } from "@/lib/fx/server-exchange-rate";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const quote = await getCurrentExchangeRates();

    return jsonOk(quote, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return internalServerError("환율 조회에 실패했습니다.", error, 503);
  }
}
