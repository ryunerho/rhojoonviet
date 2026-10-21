export type ExchangeRateStatus = "정상" | "이상";

export type ExchangeRateQuote = {
  vndToKrw: string;
  status: ExchangeRateStatus;
};

export type ExchangeRateSnapshot = ExchangeRateQuote & {
  usdToKrw: string | null;
  usdStatus: ExchangeRateStatus;
  ratesToKrw: Record<string, string>;
  // 외부 환율 API 조회에 실패했거나 지연되어 저장된 직전 환율을 그대로 돌려준 경우 true.
  // 화면은 이 값을 보고 "최신 환율을 받았다"와 "직전 환율로 대신 응답했다"를 구분한다.
  stale?: boolean;
};

export interface ExchangeRateProvider {
  getVndKrwRate(): Promise<ExchangeRateQuote>;
  getExchangeRates(): Promise<ExchangeRateSnapshot>;
}
