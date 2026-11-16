import type { SupabaseClient } from "@supabase/supabase-js";

import { internalServerError, jsonOk } from "@/lib/api/errors";
import {
  buildElectricReadingsResponse,
  getMonthRange,
  type ElectricityRateSettings,
  type ElectricReadingRow,
} from "@/lib/electric/calculations";
import { DEFAULT_ELECTRICITY_RATE_SETTINGS } from "@/lib/electric/constants";
import type { ElectricReadingsResponse } from "@/types/electric";

// 전기 기록(GLOSSARY.md) 서버 저장소: 월별 계량기 기록과 전기 단가 설정을 읽는 규칙을 한 곳에 모은다.
// 전기 기록 조회·저장 API(electric-readings/route.ts)와 수정·삭제 API([id]/route.ts)가 쓴다.

/** 전기 기록 조회 열. */
export const ELECTRIC_READING_SELECT =
  "id, reading_date, meter_value, rate_vnd_per_unit, vnd_to_krw, rate_currency, rate_amount_per_unit, rate_to_krw";

/** app_settings의 전기 단가 열. */
export const ELECTRICITY_RATE_SETTINGS_SELECT = "electricity_rate_amount, electricity_rate_currency, electricity_rate_to_krw";

type ElectricityRateSettingsRow = {
  electricity_rate_amount: string | number;
  electricity_rate_currency: string;
  electricity_rate_to_krw: string | number | null;
};

/** app_settings 행을 전기 단가 설정으로 바꾼다. 행이 없으면 기본 단가. 설정 API도 같은 규칙을 쓴다. */
export function toElectricityRateSettings(row: ElectricityRateSettingsRow | null | undefined): ElectricityRateSettings {
  return {
    electricityRateAmount: row?.electricity_rate_amount.toString() ?? DEFAULT_ELECTRICITY_RATE_SETTINGS.electricityRateAmount,
    electricityRateCurrency: row?.electricity_rate_currency ?? DEFAULT_ELECTRICITY_RATE_SETTINGS.electricityRateCurrency,
    electricityRateToKrw: row?.electricity_rate_to_krw?.toString() ?? null,
  };
}

/** 한 달의 전기 기록(일자 오름차순). */
export async function fetchElectricMonthRows(supabase: SupabaseClient, month: string) {
  const range = getMonthRange(month);
  const { data, error } = await supabase
    .from("electric_meter_readings")
    .select(ELECTRIC_READING_SELECT)
    .is("user_id", null)
    .gte("reading_date", range.start)
    .lt("reading_date", range.end)
    .order("reading_date", { ascending: true });

  if (error) return { data: [] as ElectricReadingRow[], error };
  return { data: (data ?? []) as ElectricReadingRow[], error: null };
}

/** 현재 전기 단가 설정. 조회 오류는 error로 돌려준다(호출한 쪽이 500으로 응답한다). */
export async function fetchElectricityRateSettings(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from("app_settings")
    .select(ELECTRICITY_RATE_SETTINGS_SELECT)
    .eq("id", true)
    .maybeSingle();

  if (error) return { data: null, error };
  return { data: toElectricityRateSettings(data as ElectricityRateSettingsRow | null), error: null };
}

/**
 * 그 달의 전기 기록과 단가 설정으로 전기 탭 응답을 만든다. 조회·저장·수정·삭제 API 공통.
 * 두 조회는 서로 무관하므로 동시에 보낸다. 같은 요청에서 이미 읽은 단가 설정이 있으면 knownSettings로 넘겨 다시 읽지 않는다.
 */
export async function respondWithElectricMonth(supabase: SupabaseClient, month: string, knownSettings?: ElectricityRateSettings) {
  const [rows, settings] = await Promise.all([
    fetchElectricMonthRows(supabase, month),
    knownSettings ? { data: knownSettings, error: null } : fetchElectricityRateSettings(supabase),
  ]);
  if (rows.error) return internalServerError("전기 데이터를 불러오지 못했습니다.", rows.error);
  if (settings.error) return internalServerError("전기 단가 설정을 불러오지 못했습니다.", settings.error);

  return jsonOk<ElectricReadingsResponse>(buildElectricReadingsResponse(rows.data, month, true, settings.data));
}
