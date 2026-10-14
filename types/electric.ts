import type { CurrencyCode } from "@/lib/fx/currency";

export type ElectricMeterReading = {
  id: string;
  readingDate: string;
  meterValue: string;
  dailyUsage: string;
  cumulativeUsage: string;
  dailyAmountVnd: string;
  dailyAmountKrw: string;
  cumulativeAmountVnd: string;
  cumulativeAmountKrw: string;
  rateAmountPerUnit?: string;
  rateCurrency?: CurrencyCode;
  rateToKrw?: string | null;
};

export type ElectricSummary = {
  month: string;
  baseDate: string | null;
  baseMeterValue: string | null;
  latestDate: string | null;
  latestMeterValue: string | null;
  totalUsage: string;
  totalAmountVnd: string;
  totalAmountKrw: string;
  averageDailyAmountVnd: string;
  averageDailyAmountKrw: string;
  daysFromBase: number;
  vndToKrw: string | null;
  guideMessage: string | null;
  electricityRateAmount: string;
  electricityRateCurrency: CurrencyCode;
  electricityRateToKrw: string | null;
};

export type ElectricReadingsResponse = {
  summary: ElectricSummary;
  readings: ElectricMeterReading[];
  supabaseConfigured: boolean;
};

export type SaveElectricReadingRequest = {
  readingDate?: string;
  meterValue?: string;
  vndToKrw?: string;
  replaceExisting?: {
    id: string;
    meterValue: string;
  };
};

export type SaveElectricityRateRequest = {
  electricityRateAmount?: string;
};

export type ElectricReadingConflict = {
  code: "ELECTRIC_READING_EXISTS";
  error: string;
  existingReading: Pick<ElectricMeterReading, "id" | "readingDate" | "meterValue">;
};

export type ElectricCurrency = CurrencyCode;
