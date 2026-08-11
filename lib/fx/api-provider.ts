"use client";

import type {
  ExchangeRateProvider,
  ExchangeRateQuote,
  ExchangeRateSnapshot,
} from "@/lib/fx/exchange-rate";

class ApiExchangeRateProvider implements ExchangeRateProvider {
  async getVndKrwRate(): Promise<ExchangeRateQuote> {
    const snapshot = await this.getExchangeRates();

    return {
      vndToKrw: snapshot.vndToKrw,
      status: snapshot.status,
    };
  }

  async getExchangeRates(): Promise<ExchangeRateSnapshot> {
    const response = await fetch("/api/exchange-rate", {
      cache: "no-store",
    });

    const payload = (await response.json()) as Partial<ExchangeRateSnapshot> & { error?: string };

    if (!response.ok || !payload.vndToKrw || !payload.status) {
      throw new Error(payload.error ?? "환율 조회에 실패했습니다.");
    }

    return {
      vndToKrw: payload.vndToKrw,
      status: payload.status,
      usdToKrw: payload.usdToKrw ?? null,
      usdStatus: payload.usdStatus ?? "이상",
    };
  }
}

export const apiExchangeRateProvider = new ApiExchangeRateProvider();
