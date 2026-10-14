"use client";

import type {
  ExchangeRateProvider,
  ExchangeRateQuote,
  ExchangeRateSnapshot,
} from "@/lib/fx/exchange-rate";

class ApiExchangeRateProvider implements ExchangeRateProvider {
  private pendingSnapshot: Promise<ExchangeRateSnapshot> | null = null;

  async getVndKrwRate(): Promise<ExchangeRateQuote> {
    const snapshot = await this.getExchangeRates();

    return {
      vndToKrw: snapshot.vndToKrw,
      status: snapshot.status,
    };
  }

  getExchangeRates(): Promise<ExchangeRateSnapshot> {
    if (!this.pendingSnapshot) {
      this.pendingSnapshot = this.fetchExchangeRates().finally(() => {
        this.pendingSnapshot = null;
      });
    }
    return this.pendingSnapshot;
  }

  private async fetchExchangeRates(): Promise<ExchangeRateSnapshot> {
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
      ratesToKrw: payload.ratesToKrw ?? {},
    };
  }
}

export const apiExchangeRateProvider = new ApiExchangeRateProvider();
