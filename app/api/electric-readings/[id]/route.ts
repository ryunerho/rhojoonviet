import { badRequest, internalServerError, jsonOk, notFound, serviceUnavailable } from "@/lib/api/errors";
import {
  buildElectricReadingsResponse,
  getMonthFromDate,
  getMonthRange,
  normalizeMeterValue,
  parseMeterToCenti,
  type ElectricReadingRow,
} from "@/lib/electric/calculations";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import type { ElectricReadingsResponse } from "@/types/electric";

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

type UpdateElectricReadingBody = {
  meterValue?: string;
};

const ELECTRIC_SELECT =
  "id, reading_date, meter_value, rate_vnd_per_unit, vnd_to_krw, created_at, updated_at";

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const body = (await request.json()) as UpdateElectricReadingBody;
  const meterValue = body.meterValue ? normalizeMeterValue(body.meterValue) : null;

  if (!meterValue) {
    return badRequest("계량기 수치는 0 이상의 숫자이며 소수점 둘째 자리까지만 입력할 수 있습니다.");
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
  const rowsResult = await fetchMonthRows(month);

  if (rowsResult.error) {
    return internalServerError("전기 데이터를 불러오지 못했습니다.", rowsResult.error);
  }

  const monotonicError = validateMonotonicReadings(rowsResult.data, currentRow.reading_date, meterValue);

  if (monotonicError) {
    return badRequest(monotonicError);
  }

  const { error: updateError } = await supabase
    .from("electric_meter_readings")
    .update({ meter_value: meterValue })
    .eq("id", id)
    .is("user_id", null);

  if (updateError) {
    return internalServerError("전기 기록 수정 중 오류가 발생했습니다.", updateError);
  }

  const nextRowsResult = await fetchMonthRows(month);

  if (nextRowsResult.error) {
    return internalServerError("전기 데이터를 불러오지 못했습니다.", nextRowsResult.error);
  }

  return jsonOk<ElectricReadingsResponse>(
    buildElectricReadingsResponse(nextRowsResult.data, month, true),
  );
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { id } = await context.params;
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

  return jsonOk<ElectricReadingsResponse>(
    buildElectricReadingsResponse(nextRowsResult.data, month, true),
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

function validateMonotonicReadings(rows: ElectricReadingRow[], readingDate: string, meterValue: string) {
  const nextRows = rows
    .map((row) => row.reading_date === readingDate ? { ...row, meter_value: meterValue } : row)
    .sort((a, b) => a.reading_date.localeCompare(b.reading_date));

  for (let index = 1; index < nextRows.length; index += 1) {
    const previous = nextRows[index - 1];
    const current = nextRows[index];
    const previousMeter = parseMeterToCenti(previous.meter_value.toString());
    const currentMeter = parseMeterToCenti(current.meter_value.toString());

    if (currentMeter < previousMeter) {
      if (current.reading_date === readingDate) {
        return "수정한 계량기 수치가 해당 월 기준값 또는 이전 입력값보다 작습니다.";
      }

      return "수정한 계량기 수치가 이후 날짜의 기존 계량기 수치보다 큽니다.";
    }
  }

  return null;
}
