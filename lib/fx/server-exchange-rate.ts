import "server-only";

import { after } from "next/server";

import { getSupabaseAdminClient } from "@/lib/supabase/server";
import type {
  ExchangeRateQuote,
  ExchangeRateSnapshot,
  ExchangeRateStatus,
} from "@/lib/fx/exchange-rate";

type ProviderName = "OPENEXCHANGE" | "ERAPI";

type ProviderQuote = ExchangeRateSnapshot & {
  source: string;
  publishedAt: string | null;
};

type OpenExchangeLatestResponse = {
  timestamp?: number;
  rates?: Record<string, number>;
};

type ErApiLatestResponse = {
  result?: string;
  time_last_update_unix?: number;
  rates?: Record<string, number>;
};

type ExchangeRateLogRow = {
  vnd_to_krw: string | number;
  status: ExchangeRateStatus;
  usd_to_krw: string | number | null;
  usd_status: ExchangeRateStatus;
  rates_to_krw: Record<string, number | string> | null;
  fetched_at: string;
};

const DEFAULT_OPEN_EXCHANGE_BASE_URL = "https://openexchangerates.org/api/latest.json";
const DEFAULT_ERAPI_EXCHANGE_RATE_URL = "https://open.er-api.com/v6/latest/USD";
const DEFAULT_PROVIDER_PRIORITY: ProviderName[] = ["OPENEXCHANGE", "ERAPI"];
const DEFAULT_CACHE_MAX_AGE_HOURS = 72;
const DEFAULT_LOG_RETENTION_DAYS = 365;
// 외부 환율 API가 이 시간 안에 응답하지 않으면 직전 환율로 먼저 응답한다.
// 정상 응답은 0.3~0.8초이므로, 이 값은 "장애·지연" 구간에서만 동작하는 상한이다.
const DEFAULT_HEDGE_MS = 2500;
let inFlightExchangeRateRequest: Promise<ExchangeRateSnapshot> | null = null;
let pendingRefresh: Promise<ExchangeRateSnapshot> | null = null;
let lastPrunedDate = "";

export async function getCurrentVndKrwRate(): Promise<ExchangeRateQuote> {
  const snapshot = await getCurrentExchangeRates();

  return {
    vndToKrw: snapshot.vndToKrw,
    status: snapshot.status,
  };
}

export async function getCurrentExchangeRates(): Promise<ExchangeRateSnapshot> {
  if (inFlightExchangeRateRequest) {
    return inFlightExchangeRateRequest;
  }

  const request = loadCurrentExchangeRates();
  inFlightExchangeRateRequest = request;

  try {
    return await request;
  } finally {
    if (inFlightExchangeRateRequest === request) {
      inFlightExchangeRateRequest = null;
    }
  }
}

async function loadCurrentExchangeRates(): Promise<ExchangeRateSnapshot> {
  // 이 앱은 화면을 열 때마다 최신 환율을 쓴다. 저장된 환율은 조회 실패·지연 시의 폴백으로만 쓴다.
  const refresh = startRefresh();
  const hedgeMs = readPositiveNumber(process.env.EXCHANGE_RATE_HEDGE_MS, DEFAULT_HEDGE_MS);
  const outcome = await raceWithDeadline(refresh, hedgeMs);

  // 정상 응답: 저장된 값을 보지 않고 새 환율을 그대로 쓴다.
  if (outcome.kind === "settled") {
    return outcome.snapshot;
  }

  const maxCacheAgeHours = readPositiveNumber(
    process.env.EXCHANGE_RATE_CACHE_MAX_AGE_HOURS,
    DEFAULT_CACHE_MAX_AGE_HOURS,
  );
  const fallbackQuote = await getCachedExchangeRate(maxCacheAgeHours, outcome.kind === "failed");

  if (fallbackQuote) {
    if (outcome.kind === "slow") {
      // 아직 진행 중인 조회를 응답 후에도 마무리해 다음 요청이 새 환율을 쓰게 한다.
      keepAlive(refresh);
    }

    // 새 환율을 받지 못했으므로 직전 환율로 응답했음을 알린다.
    return { ...fallbackQuote, stale: true };
  }

  // 폴백으로 쓸 값조차 없으면 끝까지 기다린다.
  return refresh;
}

// 동시 요청이 같은 갱신을 공유하도록 진행 중인 갱신을 재사용한다.
function startRefresh() {
  if (!pendingRefresh) {
    pendingRefresh = fetchAndStoreExchangeRates().finally(() => {
      pendingRefresh = null;
    });
  }

  return pendingRefresh;
}

async function raceWithDeadline(
  refresh: Promise<ExchangeRateSnapshot>,
  hedgeMs: number,
): Promise<{ kind: "settled"; snapshot: ExchangeRateSnapshot } | { kind: "slow" } | { kind: "failed" }> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      refresh.then((snapshot) => ({ kind: "settled" as const, snapshot })),
      new Promise<{ kind: "slow" }>((resolve) => {
        timer = setTimeout(() => resolve({ kind: "slow" }), hedgeMs);
      }),
    ]);
  } catch {
    return { kind: "failed" };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function keepAlive(promise: Promise<unknown>) {
  try {
    // 응답 후에도 함수가 살아 있도록 Vercel 실행 컨텍스트에 작업을 등록한다.
    after(() => promise.then(() => undefined, () => undefined));
  } catch {
    // 요청 범위 밖(스크립트·테스트)에서는 백그라운드 완료를 보장하지 않는다.
  }

  void promise.catch(() => undefined);
}

async function fetchAndStoreExchangeRates(): Promise<ExchangeRateSnapshot> {
  const failures: string[] = [];

  for (const provider of getProviderPriority()) {
    try {
      const quote = provider === "OPENEXCHANGE"
        ? await fetchOpenExchangeRate()
        : await fetchErApiExchangeRate();

      await saveExchangeRateLog(quote);

      return {
        vndToKrw: quote.vndToKrw,
        status: quote.status,
        usdToKrw: quote.usdToKrw,
        usdStatus: quote.usdStatus,
        ratesToKrw: quote.ratesToKrw,
      };
    } catch (error) {
      failures.push(`${provider}: ${error instanceof Error ? error.message : "알 수 없는 오류"}`);
    }
  }

  const maxCacheAgeHours = readPositiveNumber(
    process.env.EXCHANGE_RATE_CACHE_MAX_AGE_HOURS,
    DEFAULT_CACHE_MAX_AGE_HOURS,
  );
  const cachedQuote = await getCachedExchangeRate(maxCacheAgeHours, true);
  if (cachedQuote) {
    return { ...cachedQuote, stale: true };
  }

  throw new Error(`VND/USD 환율 조회에 실패했습니다. ${failures.join(" / ")}`.trim());
}

function getProviderPriority() {
  const configured = process.env.EXCHANGE_RATE_PROVIDER_PRIORITY
    ?.split(",")
    .map((value) => value.trim().toUpperCase())
    .filter(Boolean) ?? [];

  const providers = configured.filter((provider): provider is ProviderName => (
    provider === "OPENEXCHANGE" || provider === "ERAPI"
  ));

  return providers.length > 0 ? providers : DEFAULT_PROVIDER_PRIORITY;
}

async function fetchOpenExchangeRate(): Promise<ProviderQuote> {
  const appId = process.env.OPEN_EXCHANGE_APP_ID?.trim();

  if (!appId) {
    throw new Error("OPEN_EXCHANGE_APP_ID 환경변수가 설정되지 않았습니다.");
  }

  const endpoint = process.env.OPEN_EXCHANGE_BASE_URL?.trim() || DEFAULT_OPEN_EXCHANGE_BASE_URL;
  const url = new URL(endpoint);
  url.searchParams.set("app_id", appId);
  url.searchParams.set("show_alternative", "false");

  const payload = await fetchJsonWithTimeout<OpenExchangeLatestResponse>(url.toString(), "Open Exchange Rates");
  const krwPerUsd = readPositiveRate(payload.rates?.KRW, "Open Exchange Rates KRW");
  const vndPerUsd = readPositiveRate(payload.rates?.VND, "Open Exchange Rates VND");
  const ratesToKrw = makeRatesToKrw(payload.rates, krwPerUsd);

  return {
    vndToKrw: formatVndToKrw(krwPerUsd / vndPerUsd),
    status: "정상",
    usdToKrw: formatUsdToKrw(krwPerUsd),
    usdStatus: "정상",
    ratesToKrw,
    source: "Open Exchange Rates",
    publishedAt: payload.timestamp ? new Date(payload.timestamp * 1000).toISOString() : null,
  };
}

async function fetchErApiExchangeRate(): Promise<ProviderQuote> {
  const endpoint = process.env.ERAPI_EXCHANGE_RATE_URL?.trim() || DEFAULT_ERAPI_EXCHANGE_RATE_URL;
  const payload = await fetchJsonWithTimeout<ErApiLatestResponse>(endpoint, "ExchangeRate-API");

  if (payload.result && payload.result !== "success") {
    throw new Error("ExchangeRate-API 응답 상태가 success가 아닙니다.");
  }

  const krwPerUsd = readPositiveRate(payload.rates?.KRW, "ExchangeRate-API KRW");
  const vndPerUsd = readPositiveRate(payload.rates?.VND, "ExchangeRate-API VND");
  const ratesToKrw = makeRatesToKrw(payload.rates, krwPerUsd);

  return {
    vndToKrw: formatVndToKrw(krwPerUsd / vndPerUsd),
    status: "정상",
    usdToKrw: formatUsdToKrw(krwPerUsd),
    usdStatus: "정상",
    ratesToKrw,
    source: "ExchangeRate-API",
    publishedAt: payload.time_last_update_unix
      ? new Date(payload.time_last_update_unix * 1000).toISOString()
      : null,
  };
}

function makeRatesToKrw(rates: Record<string, number> | undefined, krwPerUsd: number) {
  if (!rates) throw new Error("환율 API에 통화 목록이 없습니다.");
  const result: Record<string, string> = { KRW: "1.00000000" };
  for (const [code, unitsPerUsd] of Object.entries(rates)) {
    if (!/^[A-Z]{3}$/.test(code) || code === "KPW") continue;
    if (typeof unitsPerUsd !== "number" || !Number.isFinite(unitsPerUsd) || unitsPerUsd <= 0) continue;
    result[code] = (krwPerUsd / unitsPerUsd).toFixed(8);
  }
  if (!result.VND || !result.USD) throw new Error("VND·USD 환율이 응답에 없습니다.");
  return result;
}

async function fetchJsonWithTimeout<T>(url: string, providerLabel: string): Promise<T> {
  const controller = new AbortController();
  const timeoutMs = Number(process.env.EXCHANGE_RATE_TIMEOUT_MS ?? "5000");
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`${providerLabel} 조회 실패: ${response.status}`);
    }

    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

function readPositiveRate(value: unknown, label: string) {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} 환율 값이 올바르지 않습니다.`);
  }

  return value;
}

function formatVndToKrw(rate: number) {
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new Error("VND/KRW 환율 값이 올바르지 않습니다.");
  }

  return rate.toFixed(8);
}

function formatUsdToKrw(rate: number) {
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new Error("USD/KRW 환율 값이 올바르지 않습니다.");
  }

  return rate.toFixed(8);
}

async function saveExchangeRateLog(quote: ProviderQuote) {
  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return;
  }

  const { error } = await supabase.from("exchange_rate_logs").insert({
    vnd_to_krw: quote.vndToKrw,
    status: quote.status,
    source: quote.source,
    published_at: quote.publishedAt,
    error_message: null,
    usd_to_krw: quote.usdToKrw,
    usd_status: quote.usdStatus,
    rates_to_krw: quote.ratesToKrw,
  });

  if (error) {
    console.error("환율 로그 저장에 실패했습니다.", error);
    return;
  }

  await pruneOldExchangeRateLogsOncePerDay(supabase);
}

// 보존 기간 정리는 하루 한 번만 수행한다(요청 경로에서 매번 삭제 쿼리를 보내지 않는다).
async function pruneOldExchangeRateLogsOncePerDay(
  supabase: NonNullable<ReturnType<typeof getSupabaseAdminClient>>,
) {
  const today = new Date().toISOString().slice(0, 10);
  if (lastPrunedDate === today) {
    return;
  }

  lastPrunedDate = today;
  await pruneOldExchangeRateLogs(supabase);
}

async function getCachedExchangeRate(maxAgeHours: number, markAsFallback: boolean): Promise<ExchangeRateSnapshot | null> {
  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return null;
  }

  const { data, error } = await supabase
    .from("exchange_rate_logs")
    .select("vnd_to_krw, status, usd_to_krw, usd_status, rates_to_krw, fetched_at")
    .eq("status", "정상" satisfies ExchangeRateStatus)
    .order("fetched_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const row = data as ExchangeRateLogRow;
  if (!row.rates_to_krw || typeof row.rates_to_krw !== "object") return null;
  const fetchedAtMs = new Date(row.fetched_at).getTime();

  if (!markAsFallback && (!row.usd_to_krw || row.usd_status !== "정상")) {
    return null;
  }

  if (Number.isFinite(maxAgeHours) && maxAgeHours > 0 && Number.isFinite(fetchedAtMs)) {
    const ageMs = Date.now() - fetchedAtMs;
    if (ageMs > maxAgeHours * 60 * 60 * 1000) {
      return null;
    }
  }

  return {
    vndToKrw: row.vnd_to_krw.toString(),
    status: markAsFallback ? "이상" : row.status,
    usdToKrw: row.usd_to_krw?.toString() ?? null,
    usdStatus: markAsFallback ? "이상" : row.usd_status,
    ratesToKrw: Object.fromEntries(Object.entries(row.rates_to_krw)
      .filter(([code, rate]) => /^[A-Z]{3}$/.test(code) && code !== "KPW" && Number(rate) > 0)
      .map(([code, rate]) => [code, Number(rate).toFixed(8)])),
  };
}

async function pruneOldExchangeRateLogs(supabase: NonNullable<ReturnType<typeof getSupabaseAdminClient>>) {
  const retentionDays = readPositiveNumber(
    process.env.EXCHANGE_RATE_LOG_RETENTION_DAYS,
    DEFAULT_LOG_RETENTION_DAYS,
  );
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000).toISOString();
  const { error } = await supabase
    .from("exchange_rate_logs")
    .delete()
    .lt("fetched_at", cutoff);

  if (error) {
    console.error("오래된 환율 로그 정리에 실패했습니다.", error);
  }
}

function readPositiveNumber(value: string | undefined, fallback: number) {
  const parsed = Number(value);

  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
