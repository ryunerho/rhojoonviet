import { convertCurrencyToKrw, convertKrwToCurrency, convertKrwToVnd } from "@/lib/fx/money";
import { getCurrencyFractionDigits } from "@/lib/fx/currency";
import { DEFAULT_ELECTRICITY_RATE_SETTINGS } from "@/lib/electric/constants";
import type { ElectricMeterReading, ElectricReadingsResponse, ElectricSummary } from "@/types/electric";

export type ElectricReadingRow = {
  id: string;
  reading_date: string;
  meter_value: string | number;
  rate_vnd_per_unit: string | number;
  vnd_to_krw: string | number;
  rate_currency?: string | null;
  rate_amount_per_unit?: string | number | null;
  rate_to_krw?: string | number | null;
};

export type ElectricityRateSettings = {
  electricityRateAmount: string;
  electricityRateCurrency: string;
  electricityRateToKrw: string | null;
};

const CENTI_SCALE = BigInt(100);
const MAX_METER_CENTI = BigInt("999999999999999999");

export function buildElectricReadingsResponse(
  rows: ElectricReadingRow[],
  month: string,
  supabaseConfigured: boolean,
  rateSettings: ElectricityRateSettings = DEFAULT_ELECTRICITY_RATE_SETTINGS,
): ElectricReadingsResponse {
  const sortedRows = [...rows].sort((a, b) => a.reading_date.localeCompare(b.reading_date));
  const baseRow = sortedRows[0] ?? null;
  const latestRow = sortedRows[sortedRows.length - 1] ?? null;
  const baseMeter = baseRow ? parseMeterToCenti(baseRow.meter_value.toString()) : null;
  const latestMeter = latestRow ? parseMeterToCenti(latestRow.meter_value.toString()) : BigInt(0);
  const totalUsageCenti = latestRow && baseMeter !== null ? latestMeter - baseMeter : BigInt(0);
  const mappedRows = sortedRows.map((row, index) => mapReading(row, sortedRows[index - 1] ?? null, baseMeter, sortedRows.slice(0, index + 1)));
  const totalAmountKrw = mappedRows.at(-1)?.cumulativeAmountKrw ?? "0";
  const latestRate = latestRow?.vnd_to_krw.toString() ?? null;
  const totalAmountVnd = latestRate ? convertKrwToVnd(totalAmountKrw, latestRate) : "0";
  const daysFromBase = baseRow && latestRow ? diffDays(baseRow.reading_date, latestRow.reading_date) : 0;
  const averageDailyAmountKrw = daysFromBase > 0
    ? divideAmountToDecimal(BigInt(totalAmountKrw), BigInt(daysFromBase))
    : "0";
  const averageDailyAmountVnd = latestRate ? convertKrwToVnd(averageDailyAmountKrw, latestRate) : "0";

  return {
    summary: {
      month,
      baseDate: baseRow?.reading_date ?? null,
      baseMeterValue: baseRow?.meter_value.toString() ?? null,
      latestDate: latestRow?.reading_date ?? null,
      latestMeterValue: latestRow?.meter_value.toString() ?? null,
      totalUsage: formatUsage(totalUsageCenti),
      totalAmountVnd,
      totalAmountKrw,
      averageDailyAmountVnd,
      averageDailyAmountKrw,
      daysFromBase,
      vndToKrw: latestRate,
      guideMessage: getGuideMessage(sortedRows.length),
      ...rateSettings,
    },
    readings: mappedRows,
    supabaseConfigured,
  };
}

/**
 * 전기 단가의 VND 환산값(옛 호환 열 rate_vnd_per_unit). VND 단가는 그대로 쓰고, 다른 통화는 단가 환율로 KRW를 구한 뒤
 * 그 기록의 vnd_to_krw로 VND로 바꾼다. 환산할 수 없으면 빈 문자열.
 */
export function electricRateVndPerUnit(input: { rateAmount: string; rateCurrency: string; rateToKrw: string; vndToKrw: string }) {
  if (input.rateCurrency === "VND") return input.rateAmount;

  try {
    const rateAmountKrw = convertCurrencyToKrw(input.rateAmount, input.rateCurrency, input.rateToKrw);
    return rateAmountKrw ? convertKrwToCurrency(rateAmountKrw, "VND", input.vndToKrw) : "";
  } catch {
    return "";
  }
}

export function getMonthFromDate(date: string) {
  return date.slice(0, 7);
}

const VIETNAM_UTC_OFFSET_MS = 7 * 60 * 60 * 1000;

/** 베트남 시각(UTC+7, 서머타임 없음) 기준 이번 달. 서버는 UTC로 돌기 때문에 서버 시각을 그대로 쓰면 매월 1일 00~07시에 지난달이 된다. */
export function getCurrentMonthValue(now: Date = new Date()) {
  return new Date(now.getTime() + VIETNAM_UTC_OFFSET_MS).toISOString().slice(0, 7);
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

  if (centi < BigInt(0) || centi > MAX_METER_CENTI) {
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
  rowsThroughCurrent: ElectricReadingRow[],
): ElectricMeterReading {
  const currentMeter = parseMeterToCenti(row.meter_value.toString());
  const previousMeter = previousRow ? parseMeterToCenti(previousRow.meter_value.toString()) : currentMeter;
  const dailyUsageCenti = currentMeter - previousMeter;
  const cumulativeUsageCenti = baseMeter === null ? BigInt(0) : currentMeter - baseMeter;
  const rateCurrency = row.rate_currency ?? "VND";
  const rateAmount = row.rate_amount_per_unit?.toString() ?? row.rate_vnd_per_unit.toString();
  const rateToKrw = row.rate_to_krw?.toString() ?? row.vnd_to_krw.toString();
  const dailySegmentKrw = previousRow
    ? calculateAmountKrw(dailyUsageCenti, rateAmount, rateCurrency, rateToKrw)
    : "0";
  const dailyDays = previousRow ? Math.max(1, diffDays(previousRow.reading_date, row.reading_date)) : 0;
  const dailyAmountKrw = dailyDays > 0
    ? divideAmountToDecimal(BigInt(dailySegmentKrw), BigInt(dailyDays))
    : "0";
  const cumulativeAmountKrw = rowsThroughCurrent.slice(1).reduce((sum, current, index) => {
    const previous = rowsThroughCurrent[index];
    const usage = parseMeterToCenti(current.meter_value.toString()) - parseMeterToCenti(previous.meter_value.toString());
    const amount = calculateAmountKrw(
      usage,
      current.rate_amount_per_unit?.toString() ?? current.rate_vnd_per_unit.toString(),
      current.rate_currency ?? "VND",
      current.rate_to_krw?.toString() ?? current.vnd_to_krw.toString(),
    );
    return sum + BigInt(amount);
  }, BigInt(0)).toString();
  const dailyAmountVnd = convertKrwToVnd(dailyAmountKrw, row.vnd_to_krw.toString());
  const cumulativeAmountVnd = convertKrwToVnd(cumulativeAmountKrw, row.vnd_to_krw.toString());
  return {
    id: row.id,
    readingDate: row.reading_date,
    meterValue: row.meter_value.toString(),
    dailyUsage: formatUsage(dailyUsageCenti),
    cumulativeUsage: formatUsage(cumulativeUsageCenti),
    dailyAmountVnd,
    dailyAmountKrw,
    cumulativeAmountVnd,
    cumulativeAmountKrw,
    rateAmountPerUnit: rateAmount,
    rateCurrency,
    rateToKrw,
  };
}

function calculateAmountKrw(usageCenti: bigint, amountPerUnit: string, currency: string, rateToKrw: string) {
  const digits = getCurrencyFractionDigits(currency);
  const [integerPart, fractionPart = ""] = amountPerUnit.trim().split(".");
  const minorUnits = BigInt(integerPart || "0") * (BigInt(10) ** BigInt(digits))
    + BigInt(fractionPart.slice(0, digits).padEnd(digits, "0") || "0");
  const rateScale = BigInt(100000000);
  const [rateInteger, rateFraction = ""] = rateToKrw.trim().split(".");
  const rate = BigInt(`${rateInteger}${rateFraction.slice(0, 8).padEnd(8, "0")}`);
  const denominator = BigInt(100) * (BigInt(10) ** BigInt(digits)) * rateScale;
  return roundDivide(usageCenti * minorUnits * rate, denominator).toString();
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

function getGuideMessage(rowCount: number): ElectricSummary["guideMessage"] {
  if (rowCount === 0) {
    return "해당 월 기준 계량기 수치가 없습니다. 첫 계량기 수치를 먼저 저장해 주세요.";
  }

  if (rowCount === 1) {
    return "해당 월 첫 입력값이 기준값입니다. 추가 입력 후 사용량과 요금이 계산됩니다.";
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

function divideAmountToDecimal(numerator: bigint, denominator: bigint) {
  const scale = BigInt(100000000);
  const scaled = roundDivide(numerator * scale, denominator);
  const integer = scaled / scale;
  const fraction = (scaled % scale).toString().padStart(8, "0").replace(/0+$/, "");
  return fraction ? `${integer}.${fraction}` : integer.toString();
}
