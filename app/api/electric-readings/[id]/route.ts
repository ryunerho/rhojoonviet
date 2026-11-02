import { badRequest, internalServerError, jsonError, jsonOk, notFound, serviceUnavailable } from "@/lib/api/errors";
import {
  buildElectricReadingsResponse,
  getMonthFromDate,
  getMonthRange,
  normalizeMeterValue,
  type ElectricReadingRow,
} from "@/lib/electric/calculations";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { isIsoDate, isUuid, readJsonObject } from "@/lib/validation/input";
import type { ElectricReadingsResponse } from "@/types/electric";

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

const INVALID_ID_MESSAGE = "전기 기록 식별자를 확인해 주세요.";

type UpdateElectricReadingBody = {
  meterValue?: string;
  /** 생략하면 기존 일자를 유지한다. 바꾸면 기존 기록과 같은 달이어야 한다. */
  readingDate?: string;
};

const ELECTRIC_SELECT =
  "id, reading_date, meter_value, rate_vnd_per_unit, vnd_to_krw, rate_currency, rate_amount_per_unit, rate_to_krw";

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;

  if (!isUuid(id)) {
    return badRequest(INVALID_ID_MESSAGE);
  }

  const body = await readJsonObject<UpdateElectricReadingBody>(request);

  if (!body) {
    return badRequest("요청 형식을 확인해 주세요.");
  }

  const meterValue = typeof body.meterValue === "string" ? normalizeMeterValue(body.meterValue) : null;

  if (!meterValue) {
    return badRequest("계량기 수치는 0 이상의 숫자이며 소수점 둘째 자리까지만 입력할 수 있습니다.");
  }

  if (body.readingDate !== undefined && !isIsoDate(body.readingDate)) {
    return badRequest("일자를 확인해 주세요.");
  }

  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return serviceUnavailable();
  }

  const { data: currentRow, error: currentError } = await supabase
    .from("electric_meter_readings")
    .select(ELECTRIC_SELECT)
    .eq("id", id)
    .is("user_id", null)
    .maybeSingle();

  if (currentError) {
    return internalServerError("전기 기록 조회 중 오류가 발생했습니다.", currentError);
  }

  if (!currentRow) {
    return notFound("수정할 전기 기록을 찾을 수 없습니다.");
  }

  const month = getMonthFromDate(currentRow.reading_date);
  const readingDate = body.readingDate ?? currentRow.reading_date;

  if (getMonthFromDate(readingDate) !== month) {
    return badRequest("일자는 같은 달 안에서만 바꿀 수 있습니다.");
  }

  const { error: updateError } = await supabase.rpc("update_electric_reading", {
    p_id: id,
    p_meter_value: meterValue,
    p_reading_date: readingDate,
  });

  if (updateError?.message?.includes("not found")) {
    return notFound("수정할 전기 기록을 찾을 수 없습니다.");
  }

  if (updateError?.message?.includes("already exists")) {
    return jsonError("이미 해당 날짜에 기록이 존재합니다. 확인해 주세요.", 409, {
      code: "ELECTRIC_READING_DATE_EXISTS",
    });
  }

  if (updateError?.message?.includes("same month")) {
    return badRequest("일자는 같은 달 안에서만 바꿀 수 있습니다.");
  }

  if (updateError?.message?.includes("lower than previous")) {
    return badRequest("수정한 계량기 수치가 해당 월 기준값 또는 이전 입력값보다 작습니다.");
  }

  if (updateError?.message?.includes("higher than next")) {
    return badRequest("수정한 계량기 수치가 이후 날짜의 기존 계량기 수치보다 큽니다.");
  }

  if (updateError) {
    return internalServerError("전기 기록 수정 중 오류가 발생했습니다.", updateError);
  }

  const nextRows = await fetchMonthRows(month);

  if (nextRows.error) {
    return internalServerError("전기 데이터를 불러오지 못했습니다.", nextRows.error);
  }

  const settings = await fetchRateSettings();
  if (settings.error) return internalServerError("전기 단가 설정을 불러오지 못했습니다.", settings.error);

  return jsonOk<ElectricReadingsResponse>(
    buildElectricReadingsResponse(nextRows.data, month, true, settings.data),
  );
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { id } = await context.params;

  if (!isUuid(id)) {
    return badRequest(INVALID_ID_MESSAGE);
  }
  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return serviceUnavailable();
  }

  const { data: currentRow, error: currentError } = await supabase
    .from("electric_meter_readings")
    .select(ELECTRIC_SELECT)
    .eq("id", id)
    .is("user_id", null)
    .maybeSingle();

  if (currentError) {
    return internalServerError("전기 기록 조회 중 오류가 발생했습니다.", currentError);
  }

  if (!currentRow) {
    return notFound("삭제할 전기 기록을 찾을 수 없습니다.");
  }

  const month = getMonthFromDate(currentRow.reading_date);
  const { error: deleteError } = await supabase
    .from("electric_meter_readings")
    .delete()
    .eq("id", id)
    .is("user_id", null);

  if (deleteError) {
    return internalServerError("전기 기록 삭제 중 오류가 발생했습니다.", deleteError);
  }

  const nextRowsResult = await fetchMonthRows(month);

  if (nextRowsResult.error) {
    return internalServerError("전기 데이터를 불러오지 못했습니다.", nextRowsResult.error);
  }

  const settings = await fetchRateSettings();
  if (settings.error) return internalServerError("전기 단가 설정을 불러오지 못했습니다.", settings.error);

  return jsonOk<ElectricReadingsResponse>(
    buildElectricReadingsResponse(nextRowsResult.data, month, true, settings.data),
  );
}

async function fetchMonthRows(month: string) {
  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return {
      data: [],
      error: "Supabase 환경변수가 설정되지 않았습니다.",
    };
  }

  const range = getMonthRange(month);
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

async function fetchRateSettings() {
  const supabase = getSupabaseAdminClient();
  if (!supabase) return { data: { electricityRateAmount: "4400", electricityRateCurrency: "VND", electricityRateToKrw: null }, error: null };
  const { data, error } = await supabase
    .from("app_settings")
    .select("electricity_rate_amount, electricity_rate_currency, electricity_rate_to_krw")
    .eq("id", true)
    .maybeSingle();
  if (error) return { data: null, error };
  const row = data as {
    electricity_rate_amount: string | number;
    electricity_rate_currency: string;
    electricity_rate_to_krw: string | number | null;
  } | null;
  return {
    data: {
      electricityRateAmount: row?.electricity_rate_amount.toString() ?? "4400",
      electricityRateCurrency: row?.electricity_rate_currency ?? "VND",
      electricityRateToKrw: row?.electricity_rate_to_krw?.toString() ?? null,
    },
    error: null,
  };
}
