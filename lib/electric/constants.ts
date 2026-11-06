import type { ElectricityRateSettings } from "@/lib/electric/calculations";

/** 단가 설정이 아직 없을 때 쓰는 기본 전기 단가(VND 4,400/kWh). 서버 응답·설정 API·전기 탭이 같은 값을 쓴다. */
export const DEFAULT_ELECTRICITY_RATE_SETTINGS: Readonly<ElectricityRateSettings> = {
  electricityRateAmount: "4400",
  electricityRateCurrency: "VND",
  electricityRateToKrw: null,
};
