import { badRequest, internalServerError, jsonError, jsonOk, serviceUnavailable } from "@/lib/api/errors";
import { getCurrencyFractionDigits, isCurrencyCode } from "@/lib/fx/currency";
import { convertCurrencyToKrw, convertKrwToCurrency } from "@/lib/fx/money";
import { getCurrentExchangeRates } from "@/lib/fx/server-exchange-rate";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type SettingsRow = {
  selected_currency: string;
  electricity_rate_amount: string | number;
  electricity_rate_currency: string;
  electricity_rate_to_krw: string | number | null;
};

export async function GET() {
  try {
    const supabase = getSupabaseAdminClient();
    // 환율과 설정은 서로 독립이므로 두 조회를 동시에 보낸다(직렬 2회 왕복 제거).
    const [rates, settingsResult] = await Promise.all([
      getCurrentExchangeRates(),
      supabase
        ? supabase
          .from("app_settings")
          .select("selected_currency, electricity_rate_amount, electricity_rate_currency, electricity_rate_to_krw")
          .eq("id", true)
          .maybeSingle()
        : Promise.resolve(null),
    ]);

    if (!supabase || !settingsResult) {
      return jsonOk({ selectedCurrency: "VND", supabaseConfigured: false, ...rates }, { headers: { "Cache-Control": "no-store" } });
    }

    const { data, error } = settingsResult;
    if (error) return internalServerError("설정 정보를 불러오지 못했습니다.", error);

    const selectedCurrency = (data as SettingsRow | null)?.selected_currency ?? "VND";
    const settings = data as SettingsRow | null;
    return jsonOk({
      selectedCurrency,
      supabaseConfigured: true,
      electricityRateAmount: settings?.electricity_rate_amount.toString() ?? "4400",
      electricityRateCurrency: settings?.electricity_rate_currency ?? "VND",
      electricityRateToKrw: settings?.electricity_rate_to_krw?.toString() ?? null,
      ...rates,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return internalServerError("설정과 환율 정보를 불러오지 못했습니다.", error, 503);
  }
}

export async function PATCH(request: Request) {
  let body: { selectedCurrency?: unknown; electricityRateAmount?: unknown; electricityRateCurrency?: unknown };
  try {
    body = await request.json() as {
      selectedCurrency?: unknown;
      electricityRateAmount?: unknown;
      electricityRateCurrency?: unknown;
    };
  } catch {
    return badRequest("통화 설정 형식을 확인해 주세요.");
  }
  const supabase = getSupabaseAdminClient();
  if (!supabase) return serviceUnavailable("설정을 저장할 DB 연결이 없습니다.");

  try {
    const rates = await getCurrentExchangeRates();
    if (body.selectedCurrency !== undefined) {
      if (!isCurrencyCode(body.selectedCurrency) || !rates.ratesToKrw[body.selectedCurrency]) {
        return badRequest("현재 환율 API가 지원하지 않는 통화입니다.");
      }
      const { data, error } = await supabase
        .from("app_settings")
        .upsert({ id: true, selected_currency: body.selectedCurrency }, { onConflict: "id" })
        .select("selected_currency")
        .single();
      if (error) return internalServerError("통화 설정을 저장하지 못했습니다.", error);
      return jsonOk({ selectedCurrency: (data as Pick<SettingsRow, "selected_currency">).selected_currency });
    }

    if (body.electricityRateAmount !== undefined) {
      const { data: settingsData, error: settingsError } = await supabase
        .from("app_settings")
        .select("selected_currency")
        .eq("id", true)
        .single();
      if (settingsError) return internalServerError("현재 통화 설정을 확인하지 못했습니다.", settingsError);
      const currency = (settingsData as { selected_currency: string }).selected_currency;
      if (body.electricityRateCurrency !== currency) {
        return jsonError("통화 설정이 변경되었습니다. 표시된 단가를 다시 확인해 주세요.", 409);
      }
      if (!isCurrencyCode(currency) || !rates.ratesToKrw[currency]) return badRequest("전기 단가 통화를 확인해 주세요.");
      const amount = typeof body.electricityRateAmount === "string" ? body.electricityRateAmount.trim().replace(/,/g, "") : "";
      const fractionDigits = getCurrencyFractionDigits(currency);
      const pattern = fractionDigits > 0 ? new RegExp(`^\\d{1,18}(?:\\.\\d{1,${fractionDigits}})?$`) : /^\\d{1,18}$/;
      if (!pattern.test(amount) || Number(amount) <= 0) return badRequest("전기 단가를 확인해 주세요.");
      const rateToKrw = rates.ratesToKrw[currency];
      const amountKrw = convertCurrencyToKrw(amount, currency, rateToKrw);
      const vndPerKrw = rates.ratesToKrw.VND;
      if (!amountKrw || !vndPerKrw) return badRequest("전기 단가를 환산할 환율이 없습니다.");
      const rateVnd = convertKrwToCurrency(amountKrw, "VND", vndPerKrw);
      const { data: updatedSettings, error } = await supabase.from("app_settings").update({
        electricity_rate_amount: amount,
        electricity_rate_currency: currency,
        electricity_rate_to_krw: rateToKrw,
      }).eq("id", true).eq("selected_currency", currency).select("id").maybeSingle();
      if (error) return internalServerError("전기 단가를 저장하지 못했습니다.", error);
      if (!updatedSettings) return jsonError("통화 설정이 변경되었습니다. 표시된 단가를 다시 확인해 주세요.", 409);
      return jsonOk({
        electricityRateAmount: amount,
        electricityRateCurrency: currency,
        electricityRateToKrw: rateToKrw,
        electricityRateVnd: rateVnd,
      });
    }
    return badRequest("저장할 설정을 선택해 주세요.");
  } catch {
    return serviceUnavailable("통화 지원 목록을 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.");
  }
}
