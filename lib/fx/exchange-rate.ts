export type ExchangeRateStatus = "정상" | "이상";

export type ExchangeRateQuote = {
  vndToKrw: string;
  status: ExchangeRateStatus;
};

export type ExchangeRateSnapshot = ExchangeRateQuote & {
  usdToKrw: string | null;
  usdStatus: ExchangeRateStatus;
  ratesToKrw: Record<string, string>;
};

export interface ExchangeRateProvider {
  getVndKrwRate(): Promise<ExchangeRateQuote>;
  getExchangeRates(): Promise<ExchangeRateSnapshot>;
}
