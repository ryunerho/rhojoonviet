import { NextResponse } from "next/server";

import { getCurrentVndKrwRate } from "@/lib/fx/server-exchange-rate";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const quote = await getCurrentVndKrwRate();

    return NextResponse.json(quote, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "환율 조회에 실패했습니다.",
        status: "이상",
      },
      { status: 503 },
    );
  }
}
