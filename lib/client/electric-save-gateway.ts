import { apiErrorMessage, jsonRequest, requestApi, type ApiPayload } from "@/lib/client/api-request";
import type { CurrencyCode } from "@/lib/fx/currency";
import type { ElectricReadingConflict, ElectricReadingsResponse } from "@/types/electric";

// 전기 화면의 쓰기 경로 (Task 92). 단가 저장, 기록 저장(같은 날 교체 포함), 수정, 삭제.
// 응답 규칙은 거래 저장(Task 90)과 같다: 응답이 없거나 본문을 읽지 못하면 한국어 기본 문구,
// 2xx면 저장된 것으로 본다. 본문이 없으면 month가 null이고 화면이 전기 기록을 다시 불러온다.

export const ELECTRIC_SAVE_FAILED_MESSAGE = "저장에 실패했습니다.";
export const ELECTRIC_EDIT_FAILED_MESSAGE = "수정에 실패했습니다.";
export const ELECTRIC_DELETE_FAILED_MESSAGE = "삭제에 실패했습니다.";
export const ELECTRICITY_RATE_SAVE_FAILED_MESSAGE = "전기 단가를 저장하지 못했습니다.";

export type ElectricWriteFailure =
  | { kind: "rejected"; message: string }
  | { kind: "noResponse"; message: string };

export type ElectricMonthResult = { kind: "ok"; month: ElectricReadingsResponse | null } | ElectricWriteFailure;

export type ElectricReadingDraft = { readingDate: string; meterValue: string };
export type ElectricExistingReading = ElectricReadingConflict["existingReading"];

function toMonth(payload: ApiPayload) {
  return Array.isArray(payload.readings) ? payload as unknown as ElectricReadingsResponse : null;
}

function isExistingReading(value: unknown): value is ElectricExistingReading {
  const reading = value as Partial<ElectricExistingReading> | null;
  return Boolean(reading && typeof reading.id === "string" && typeof reading.readingDate === "string" && typeof reading.meterValue === "string");
}

export async function saveElectricityRate(amount: string, currency: CurrencyCode): Promise<{ kind: "ok" } | ElectricWriteFailure> {
  const response = await requestApi("/api/settings", jsonRequest("PATCH", {
    electricityRateAmount: amount,
    electricityRateCurrency: currency,
  }));

  if (response.kind === "noResponse") return { kind: "noResponse", message: ELECTRICITY_RATE_SAVE_FAILED_MESSAGE };
  if (!response.ok) return { kind: "rejected", message: apiErrorMessage(response.payload, ELECTRICITY_RATE_SAVE_FAILED_MESSAGE) };
  return { kind: "ok" };
}

/**
 * 계량기 기록 저장. vndToKrw는 저장 직전에 받은 환율이다.
 * 같은 날 기록이 있으면 readingExists(교체 확인), existingReading을 주면 그 기록을 교체한다.
 */
export async function saveElectricReading(
  draft: ElectricReadingDraft,
  vndToKrw: string,
  existingReading?: ElectricExistingReading,
): Promise<ElectricMonthResult | { kind: "readingExists"; existingReading: ElectricExistingReading }> {
  const response = await requestApi("/api/electric-readings", jsonRequest("POST", {
    ...draft,
    vndToKrw,
    ...(existingReading && {
      replaceExisting: { id: existingReading.id, meterValue: existingReading.meterValue },
    }),
  }));

  if (response.kind === "noResponse") return { kind: "noResponse", message: ELECTRIC_SAVE_FAILED_MESSAGE };

  const { payload } = response;

  if (response.status === 409 && payload.code === "ELECTRIC_READING_EXISTS" && isExistingReading(payload.existingReading)) {
    return { kind: "readingExists", existingReading: payload.existingReading };
  }

  if (!response.ok) return { kind: "rejected", message: apiErrorMessage(payload, ELECTRIC_SAVE_FAILED_MESSAGE) };
  return { kind: "ok", month: toMonth(payload) };
}

/** 기록 수정. 다른 기록과 날짜가 겹치면 dateExists. */
export async function updateElectricReading(
  id: string,
  edit: ElectricReadingDraft,
): Promise<ElectricMonthResult | { kind: "dateExists" }> {
  const response = await requestApi(`/api/electric-readings/${id}`, jsonRequest("PATCH", {
    meterValue: edit.meterValue,
    readingDate: edit.readingDate,
  }));

  if (response.kind === "noResponse") return { kind: "noResponse", message: ELECTRIC_EDIT_FAILED_MESSAGE };

  const { payload } = response;

  if (response.status === 409 && payload.code === "ELECTRIC_READING_DATE_EXISTS") return { kind: "dateExists" };
  if (!response.ok) return { kind: "rejected", message: apiErrorMessage(payload, ELECTRIC_EDIT_FAILED_MESSAGE) };
  return { kind: "ok", month: toMonth(payload) };
}

export async function deleteElectricReading(id: string): Promise<ElectricMonthResult> {
  const response = await requestApi(`/api/electric-readings/${id}`, { method: "DELETE" });

  if (response.kind === "noResponse") return { kind: "noResponse", message: ELECTRIC_DELETE_FAILED_MESSAGE };
  if (!response.ok) return { kind: "rejected", message: apiErrorMessage(response.payload, ELECTRIC_DELETE_FAILED_MESSAGE) };
  return { kind: "ok", month: toMonth(response.payload) };
}
