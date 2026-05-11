"use client";

import type { ExchangeRateProvider, ExchangeRateQuote } from "@/lib/fx/exchange-rate";

class ApiExchangeRateProvider implements ExchangeRateProvider {
  async getVndKrwRate(): Promise<ExchangeRateQuote> {
    const response = await fetch("/api/exchange-rate", {
      cache: "no-store",
    });

    const payload = (await response.json()) as Partial<ExchangeRateQuote> & { error?: string };

    if (!response.ok || !payload.vndToKrw || !payload.status) {
      throw new Error(payload.error ?? "환율 조회에 실패했습니다.");
    }

    return {
      vndToKrw: payload.vndToKrw,
      status: payload.status,
    };
  }
}

export const apiExchangeRateProvider = new ApiExchangeRateProvider();
