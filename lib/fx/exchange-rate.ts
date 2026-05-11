export type ExchangeRateStatus = "정상" | "이상";

export type ExchangeRateQuote = {
  vndToKrw: string;
  status: ExchangeRateStatus;
};

export interface ExchangeRateProvider {
  getVndKrwRate(): Promise<ExchangeRateQuote>;
}
