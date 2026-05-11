import type { CurrencyCode } from "@/lib/fx/currency";

export type ElectricMeterReading = {
  id: string;
  readingDate: string;
  meterValue: string;
  rateVndPerUnit: string;
  vndToKrw: string;
  dailyUsage: string;
  cumulativeUsage: string;
  dailyAmountVnd: string;
  dailyAmountKrw: string;
  cumulativeAmountVnd: string;
  cumulativeAmountKrw: string;
  createdAt: string;
  updatedAt: string;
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
};

export type ElectricCurrency = CurrencyCode;
