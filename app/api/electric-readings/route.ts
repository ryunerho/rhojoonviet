import type { SupabaseClient } from "@supabase/supabase-js";

import { badRequest, internalServerError, jsonError, jsonOk, serviceUnavailable } from "@/lib/api/errors";
import {
  buildElectricReadingsResponse,
  getCurrentMonthValue,
  getMonthFromDate,
  getMonthRange,
  isIsoDate,
  isMonthValue,
  normalizeMeterValue,
  type ElectricReadingRow,
} from "@/lib/electric/calculations";
import { ELECTRIC_RATE_VND_PER_KWH } from "@/lib/electric/constants";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import type { ElectricReadingConflict, ElectricReadingsResponse, SaveElectricReadingRequest } from "@/types/electric";

const ELECTRIC_SELECT =
  "id, reading_date, meter_value, rate_vnd_per_unit, vnd_to_krw";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const requestedMonth = searchParams.get("month");
  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return jsonOk<ElectricReadingsResponse>(
      buildElectricReadingsResponse([], requestedMonth && isMonthValue(requestedMonth) ? requestedMonth : getCurrentMonthValue(), false),
    );
  }

  const month = requestedMonth && isMonthValue(requestedMonth)
    ? requestedMonth
    : await getLatestReadingMonth(supabase);
  const rows = await fetchMonthRows(supabase, month);

  if (rows.error) {
    return internalServerError("전기 데이터를 불러오지 못했습니다.", rows.error);
  }

  return jsonOk<ElectricReadingsResponse>(
    buildElectricReadingsResponse(rows.data, month, true),
  );
}

export async function POST(request: Request) {
  const body = (await request.json()) as SaveElectricReadingRequest;
  const validationError = validateBody(body);

  if (validationError) {
    return badRequest(validationError);
  }

  const readingDate = body.readingDate as string;
  const meterValue = normalizeMeterValue(body.meterValue as string) as string;
  const vndToKrw = (body.vndToKrw as string).trim();
  const month = getMonthFromDate(readingDate);
  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return serviceUnavailable();
  }

  const { data: existingReading, error: existingError } = await supabase
    .from("electric_meter_readings")
    .select("id, reading_date, meter_value")
    .is("user_id", null)
    .eq("reading_date", readingDate)
    .maybeSingle();

  if (existingError) {
    return internalServerError("기존 전기 기록을 확인하지 못했습니다. 다시 시도해 주세요.", existingError);
  }

  if (existingReading) {
    const existingMeterValue = normalizeMeterValue(String(existingReading.meter_value)) as string;
    const confirmation = body.replaceExisting;

    if (!confirmation
      || confirmation.id !== existingReading.id
      || normalizeMeterValue(confirmation.meterValue) !== existingMeterValue) {
      return jsonOk<ElectricReadingConflict>({
        code: "ELECTRIC_READING_EXISTS",
        error: "해당 날짜에 계량기 기록이 있습니다. 새 수치로 수정할지 확인해 주세요.",
        existingReading: {
          id: existingReading.id,
          readingDate: existingReading.reading_date,
          meterValue: existingMeterValue,
        },
      }, { status: 409 });
    }
  } else if (body.replaceExisting) {
    return jsonError("수정할 기록이 삭제되었습니다. 취소 후 다시 저장해 주세요.", 409);
  }

  const saveResult = await supabase.rpc("upsert_electric_reading", {
    p_reading_date: readingDate,
    p_meter_value: meterValue,
    p_rate_vnd_per_unit: ELECTRIC_RATE_VND_PER_KWH,
    p_vnd_to_krw: vndToKrw,
  });

  if (saveResult.error?.message?.includes("lower than previous")) {
    return badRequest("입력한 계량기 수치가 해당 월 기준값 또는 이전 입력값보다 작습니다.");
  }

  if (saveResult.error?.message?.includes("higher than next")) {
    return badRequest("입력한 계량기 수치가 이후 날짜의 기존 계량기 수치보다 큽니다.");
  }

  if (saveResult.error) {
    return internalServerError("전기 기록 저장 중 오류가 발생했습니다.", saveResult.error);
  }

  const nextMonthData = await fetchMonthRows(supabase, month);

  if (nextMonthData.error) {
    return internalServerError("전기 데이터를 불러오지 못했습니다.", nextMonthData.error);
  }

  return jsonOk<ElectricReadingsResponse>(
    buildElectricReadingsResponse(nextMonthData.data, month, true),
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

  if (body.replaceExisting !== undefined
    && (!body.replaceExisting
      || typeof body.replaceExisting.id !== "string"
      || !body.replaceExisting.id
      || typeof body.replaceExisting.meterValue !== "string"
      || !normalizeMeterValue(body.replaceExisting.meterValue))) {
    return "수정할 기존 기록을 다시 확인해 주세요.";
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
      error,
    };
  }

  return {
    data: (data ?? []) as ElectricReadingRow[],
    error: null,
  };
}
