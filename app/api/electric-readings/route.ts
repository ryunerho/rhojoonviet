import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  buildElectricReadingsResponse,
  getCurrentMonthValue,
  getMonthFromDate,
  getMonthRange,
  isIsoDate,
  isMonthValue,
  normalizeMeterValue,
  parseMeterToCenti,
  type ElectricReadingRow,
} from "@/lib/electric/calculations";
import { ELECTRIC_RATE_VND_PER_KWH } from "@/lib/electric/constants";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import type { ElectricReadingsResponse, SaveElectricReadingRequest } from "@/types/electric";

const ELECTRIC_SELECT =
  "id, reading_date, meter_value, rate_vnd_per_unit, vnd_to_krw, created_at, updated_at";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const requestedMonth = searchParams.get("month");
  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return NextResponse.json<ElectricReadingsResponse>(
      buildElectricReadingsResponse([], requestedMonth && isMonthValue(requestedMonth) ? requestedMonth : getCurrentMonthValue(), false),
    );
  }

  const month = requestedMonth && isMonthValue(requestedMonth)
    ? requestedMonth
    : await getLatestReadingMonth(supabase);
  const rows = await fetchMonthRows(supabase, month);

  if (rows.error) {
    return NextResponse.json({ error: rows.error }, { status: 500 });
  }

  return NextResponse.json<ElectricReadingsResponse>(
    buildElectricReadingsResponse(rows.data, month, true),
  );
}

export async function POST(request: Request) {
  const body = (await request.json()) as SaveElectricReadingRequest;
  const validationError = validateBody(body);

  if (validationError) {
    return NextResponse.json({ error: validationError }, { status: 400 });
  }

  const readingDate = body.readingDate as string;
  const meterValue = normalizeMeterValue(body.meterValue as string) as string;
  const vndToKrw = (body.vndToKrw as string).trim();
  const month = getMonthFromDate(readingDate);
  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return NextResponse.json({ error: "Supabase 환경변수가 설정되지 않았습니다." }, { status: 503 });
  }

  const range = getMonthRange(month);
  const { data: monthData, error: monthError } = await supabase
    .from("electric_meter_readings")
    .select(ELECTRIC_SELECT)
    .is("user_id", null)
    .gte("reading_date", range.start)
    .lt("reading_date", range.end)
    .order("reading_date", { ascending: true });

  if (monthError) {
    return NextResponse.json({ error: monthError.message }, { status: 500 });
  }

  const existingRows = (monthData ?? []) as ElectricReadingRow[];
  const monotonicError = validateMonotonicReadings(existingRows, readingDate, meterValue);

  if (monotonicError) {
    return NextResponse.json({ error: monotonicError }, { status: 400 });
  }

  const existing = existingRows.find((row) => row.reading_date === readingDate);
  const payload = {
    reading_date: readingDate,
    meter_value: meterValue,
    rate_vnd_per_unit: ELECTRIC_RATE_VND_PER_KWH,
    vnd_to_krw: vndToKrw,
  };

  const saveResult = existing
    ? await supabase
        .from("electric_meter_readings")
        .update(payload)
        .eq("id", existing.id)
        .select(ELECTRIC_SELECT)
        .single()
    : await supabase
        .from("electric_meter_readings")
        .insert({
          user_id: null,
          ...payload,
        })
        .select(ELECTRIC_SELECT)
        .single();

  if (saveResult.error) {
    return NextResponse.json({ error: saveResult.error.message }, { status: 500 });
  }

  const { data: nextMonthData, error: nextMonthError } = await supabase
    .from("electric_meter_readings")
    .select(ELECTRIC_SELECT)
    .is("user_id", null)
    .gte("reading_date", range.start)
    .lt("reading_date", range.end)
    .order("reading_date", { ascending: true });

  if (nextMonthError) {
    return NextResponse.json({ error: nextMonthError.message }, { status: 500 });
  }

  return NextResponse.json<ElectricReadingsResponse>(
    buildElectricReadingsResponse((nextMonthData ?? []) as ElectricReadingRow[], month, true),
  );
}

function validateBody(body: SaveElectricReadingRequest) {
  if (!body.readingDate || !isIsoDate(body.readingDate)) {
    return "일자를 확인해 주세요.";
  }

  if (!body.meterValue || !normalizeMeterValue(body.meterValue)) {
    return "계량기 수치는 0 이상의 숫자이며 소수점 둘째 자리까지만 입력할 수 있습니다.";
  }

  if (!body.vndToKrw || !/^\d+(\.\d{1,8})?$/.test(body.vndToKrw.trim()) || Number(body.vndToKrw) <= 0) {
    return "환율 상태를 확인해 주세요.";
  }

  return null;
}

async function getLatestReadingMonth(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from("electric_meter_readings")
    .select("reading_date")
    .is("user_id", null)
    .order("reading_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data?.reading_date) {
    return getCurrentMonthValue();
  }

  return getMonthFromDate(data.reading_date);
}

async function fetchMonthRows(supabase: SupabaseClient, monthValue: string) {
  const range = getMonthRange(monthValue);
  const { data, error } = await supabase
    .from("electric_meter_readings")
    .select(ELECTRIC_SELECT)
    .is("user_id", null)
    .gte("reading_date", range.start)
    .lt("reading_date", range.end)
    .order("reading_date", { ascending: true });

  if (error) {
    return {
      data: [],
      error: error.message,
    };
  }

  return {
    data: (data ?? []) as ElectricReadingRow[],
    error: null,
  };
}

function validateMonotonicReadings(rows: ElectricReadingRow[], readingDate: string, meterValue: string) {
  const nextRows = [
    ...rows.filter((row) => row.reading_date !== readingDate),
    {
      id: "pending",
      reading_date: readingDate,
      meter_value: meterValue,
      rate_vnd_per_unit: ELECTRIC_RATE_VND_PER_KWH.toString(),
      vnd_to_krw: "1",
      created_at: "",
      updated_at: "",
    },
  ].sort((a, b) => a.reading_date.localeCompare(b.reading_date));

  for (let index = 1; index < nextRows.length; index += 1) {
    const previous = nextRows[index - 1];
    const current = nextRows[index];
    const previousMeter = parseMeterToCenti(previous.meter_value.toString());
    const currentMeter = parseMeterToCenti(current.meter_value.toString());

    if (currentMeter < previousMeter) {
      if (current.reading_date === readingDate) {
        return "입력한 계량기 수치가 해당 월 기준값 또는 이전 입력값보다 작습니다.";
      }

      return "입력한 계량기 수치가 이후 날짜의 기존 계량기 수치보다 큽니다.";
    }
  }

  return null;
}
