import { convertVndToKrw } from "@/lib/fx/money";
import type { ElectricMeterReading, ElectricReadingsResponse, ElectricSummary } from "@/types/electric";

export type ElectricReadingRow = {
  id: string;
  reading_date: string;
  meter_value: string | number;
  rate_vnd_per_unit: string | number;
  vnd_to_krw: string | number;
  created_at: string;
  updated_at: string;
};

const CENTI_SCALE = BigInt(100);

export function buildElectricReadingsResponse(
  rows: ElectricReadingRow[],
  month: string,
  supabaseConfigured: boolean,
): ElectricReadingsResponse {
  const sortedRows = [...rows].sort((a, b) => a.reading_date.localeCompare(b.reading_date));
  const monthStartDate = `${month}-01`;
  const baseRow = sortedRows.find((row) => row.reading_date === monthStartDate) ?? null;
  const latestRow = sortedRows[sortedRows.length - 1] ?? null;
  const hasMonthStartBasis = Boolean(baseRow);
  const baseMeter = baseRow ? parseMeterToCenti(baseRow.meter_value.toString()) : null;
  const latestMeter = latestRow ? parseMeterToCenti(latestRow.meter_value.toString()) : BigInt(0);
  const latestRate = latestRow?.vnd_to_krw.toString() ?? null;
  const totalUsageCenti = latestRow && baseMeter !== null ? latestMeter - baseMeter : BigInt(0);
  const totalAmountVnd = latestRow && baseMeter !== null
    ? calculateAmountVnd(totalUsageCenti, latestRow.rate_vnd_per_unit.toString())
    : "0";
  const daysFromBase = baseRow && latestRow ? diffDays(baseRow.reading_date, latestRow.reading_date) : 0;
  const averageDailyAmountVnd =
    daysFromBase > 0 ? roundDivide(BigInt(totalAmountVnd), BigInt(daysFromBase)).toString() : "0";

  return {
    summary: {
      month,
      baseDate: baseRow?.reading_date ?? null,
      baseMeterValue: baseRow?.meter_value.toString() ?? null,
      latestDate: latestRow?.reading_date ?? null,
      latestMeterValue: latestRow?.meter_value.toString() ?? null,
      totalUsage: formatUsage(totalUsageCenti),
      totalAmountVnd,
      totalAmountKrw: latestRate ? convertVndToKrw(totalAmountVnd, latestRate) : "0",
      averageDailyAmountVnd,
      averageDailyAmountKrw: latestRate ? convertVndToKrw(averageDailyAmountVnd, latestRate) : "0",
      daysFromBase,
      vndToKrw: latestRate,
      guideMessage: getGuideMessage(sortedRows.length, hasMonthStartBasis),
    },
    readings: sortedRows.map((row, index) => mapReading(row, sortedRows[index - 1] ?? null, baseMeter)),
    supabaseConfigured,
  };
}

export function getMonthFromDate(date: string) {
  return date.slice(0, 7);
}

export function getCurrentMonthValue() {
  const date = new Date();
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");

  return `${year}-${month}`;
}

export function getMonthRange(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const start = new Date(Date.UTC(year, monthNumber - 1, 1));
  const end = new Date(Date.UTC(year, monthNumber, 1));

  return {
    start: formatDate(start),
    end: formatDate(end),
  };
}

export function isIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function isMonthValue(value: string) {
  if (!/^\d{4}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month] = value.split("-").map(Number);

  return year >= 1900 && month >= 1 && month <= 12;
}

export function normalizeMeterValue(value: string) {
  const trimmed = value.trim().replace(/,/g, "");

  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }

  const centi = parseMeterToCenti(trimmed);

  if (centi < BigInt(0)) {
    return null;
  }

  return formatUsage(centi);
}

export function parseMeterToCenti(value: string) {
  const [integerPart, fractionPart = ""] = value.trim().replace(/,/g, "").split(".");
  const normalizedInteger = integerPart.replace(/[^\d]/g, "") || "0";
  const normalizedFraction = fractionPart.replace(/[^\d]/g, "").slice(0, 2).padEnd(2, "0");

  return BigInt(`${normalizedInteger}${normalizedFraction}`);
}

function mapReading(
  row: ElectricReadingRow,
  previousRow: ElectricReadingRow | null,
  baseMeter: bigint | null,
): ElectricMeterReading {
  const currentMeter = parseMeterToCenti(row.meter_value.toString());
  const previousMeter = previousRow ? parseMeterToCenti(previousRow.meter_value.toString()) : currentMeter;
  const dailyUsageCenti = currentMeter - previousMeter;
  const cumulativeUsageCenti = baseMeter === null ? BigInt(0) : currentMeter - baseMeter;
  const dailyAmountVnd = previousRow
    ? calculateAverageAmountVnd(
      dailyUsageCenti,
      row.rate_vnd_per_unit.toString(),
      diffDays(previousRow.reading_date, row.reading_date),
    )
    : "0";
  const cumulativeAmountVnd = baseMeter === null
    ? "0"
    : calculateAmountVnd(cumulativeUsageCenti, row.rate_vnd_per_unit.toString());
  const vndToKrw = row.vnd_to_krw.toString();

  return {
    id: row.id,
    readingDate: row.reading_date,
    meterValue: row.meter_value.toString(),
    rateVndPerUnit: row.rate_vnd_per_unit.toString(),
    vndToKrw,
    dailyUsage: formatUsage(dailyUsageCenti),
    cumulativeUsage: formatUsage(cumulativeUsageCenti),
    dailyAmountVnd,
    dailyAmountKrw: convertVndToKrw(dailyAmountVnd, vndToKrw),
    cumulativeAmountVnd,
    cumulativeAmountKrw: convertVndToKrw(cumulativeAmountVnd, vndToKrw),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function calculateAmountVnd(usageCenti: bigint, rateVndPerUnit: string) {
  const normalizedRate = rateVndPerUnit.trim().replace(/[^\d]/g, "");
  const amount = roundDivide(usageCenti * BigInt(normalizedRate || "0"), CENTI_SCALE);

  return amount.toString();
}

function calculateAverageAmountVnd(usageCenti: bigint, rateVndPerUnit: string, elapsedDays: number) {
  const amountVnd = BigInt(calculateAmountVnd(usageCenti, rateVndPerUnit));
  const safeElapsedDays = Math.max(1, elapsedDays);

  return roundDivide(amountVnd, BigInt(safeElapsedDays)).toString();
}

function formatUsage(value: bigint) {
  const sign = value < BigInt(0) ? "-" : "";
  const absolute = value < BigInt(0) ? -value : value;
  const integerPart = absolute / CENTI_SCALE;
  const fractionPart = absolute % CENTI_SCALE;

  if (fractionPart === BigInt(0)) {
    return `${sign}${integerPart.toString()}`;
  }

  return `${sign}${integerPart.toString()}.${fractionPart.toString().padStart(2, "0").replace(/0+$/, "")}`;
}

function getGuideMessage(rowCount: number, hasMonthStartBasis: boolean): ElectricSummary["guideMessage"] {
  if (rowCount === 0) {
    return "해당 월 기준 계량기 수치가 없습니다. 월초 또는 첫 기준 수치를 먼저 저장해 주세요.";
  }

  if (!hasMonthStartBasis) {
    return "해당 월 초 기준 계량기 수치가 없습니다. 월 사용량과 요금을 계산하려면 1일 계량기 수치를 먼저 저장해 주세요.";
  }

  if (rowCount === 1) {
    return "해당 월 기준값만 있습니다. 추가 입력 후 사용량과 요금이 계산됩니다.";
  }

  return null;
}

function diffDays(from: string, to: string) {
  const fromDate = new Date(`${from}T00:00:00Z`);
  const toDate = new Date(`${to}T00:00:00Z`);
  const diff = toDate.getTime() - fromDate.getTime();

  return Math.max(0, Math.round(diff / 86_400_000));
}

function formatDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function roundDivide(numerator: bigint, denominator: bigint) {
  if (denominator === BigInt(0)) {
    return BigInt(0);
  }

  return (numerator + denominator / BigInt(2)) / denominator;
}
