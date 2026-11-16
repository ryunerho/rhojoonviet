"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { isCurrencyCode, type CurrencyCode } from "@/lib/fx/currency";
import type { ExchangeRateStatus } from "@/lib/fx/exchange-rate";
import { apiErrorMessage, jsonRequest, requestApi } from "@/lib/client/api-request";
import { createRateKeeper, type RateSnapshot } from "@/lib/client/rate-keeper";

export type CurrencyOption = { code: CurrencyCode; nameKo: string; nameEn: string };
type SettingsPayload = {
  selectedCurrency?: string;
  supabaseConfigured?: boolean;
  status?: ExchangeRateStatus;
  stale?: boolean;
  ratesToKrw?: Record<string, string>;
  vndToKrw?: string;
  usdToKrw?: string | null;
};
type AppSettingsValue = {
  selectedCurrency: CurrencyCode;
  selectedCurrencyVersion: number;
  currencyOptions: CurrencyOption[];
  localQaMode: boolean;
  qaRatesSnapshot: boolean;
  ratesToKrw: Record<string, string>;
  rateStatus: ExchangeRateStatus;
  loadingSettings: boolean;
  refreshingRates: boolean;
  settingsError: string;
  updateSelectedCurrency: (currency: CurrencyCode) => Promise<void>;
  // 최신 환율을 다시 받아온다. 최신 환율을 받았으면 true, 직전 환율로 대신 응답했거나 실패하면 false.
  refreshRates: () => Promise<boolean>;
  // 입력 화면(입력 시트, 전기 탭)을 열 때 부른다. 60초와 상관없이 최신 환율을 받는다.
  refreshRatesOnOpen: () => void;
  // 저장 직전에 부른다. 조회 중이면 그 결과를, 마지막 조회가 RATE_REFRESH_AFTER_MS를 넘었으면 새로 받은 환율을 돌려준다.
  // 환율을 받지 못하면 null. 돌려받은 환율로 금액을 계산해 저장한다(화면 state는 아직 옛 값일 수 있다).
  ratesForSaving: () => Promise<RateSnapshot | null>;
};

const AppSettingsContext = createContext<AppSettingsValue | null>(null);
const EXCLUDED_CURRENCIES = new Set(["KPW"]);
const LOCAL_QA_CURRENCY_KEY = "rhojoonviet.local-qa.selected-currency.v1";
// RATE_REFRESH_AFTER_MS(60초): 실측 환율 변동은 하루 약 0.4%라 1분 안의 차이는 무시할 수 있다.
// 저장 직전 재조회와 앱 복귀 재조회가 이 기준을 쓴다(입력 화면을 열 때는 항상 조회).

export function AppSettingsProvider({ children }: { children: ReactNode }) {
  const [selectedCurrency, setSelectedCurrency] = useState<CurrencyCode>("VND");
  const [selectedCurrencyVersion, setSelectedCurrencyVersion] = useState(0);
  const [ratesToKrw, setRatesToKrw] = useState<Record<string, string>>({});
  const [localQaMode, setLocalQaMode] = useState(false);
  const [qaRatesSnapshot, setQaRatesSnapshot] = useState(false);
  const [rateStatus, setRateStatus] = useState<ExchangeRateStatus>("이상");
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [refreshingRates, setRefreshingRates] = useState(false);
  const [settingsError, setSettingsError] = useState("");
  const qaSnapshotRef = useRef<RateSnapshot | null>(null);
  const [{ rateKeeper, lastPayload }] = useState(() => {
    // 첫 조회 응답의 통화 설정을 읽기 위해 마지막 응답을 둔다.
    const lastPayload: { current: SettingsPayload | null } = { current: null };
    const keeper = createRateKeeper({
      fetchRates: async () => {
        const payload = await fetchSettingsPayload();
        lastPayload.current = payload;
        return { ratesToKrw: toRatesToKrw(payload), status: payload.status ?? "이상", stale: payload.stale === true };
      },
      onChange: ({ snapshot, refreshing }) => {
        setRefreshingRates(refreshing);
        if (snapshot) {
          // 값이 같은 환율표는 이전 객체를 유지해, 환율에 의존하는 집계(달력·분석)를 다시 계산하지 않게 한다.
          setRatesToKrw((current) => (sameRates(current, snapshot.ratesToKrw) ? current : snapshot.ratesToKrw));
          setRateStatus(snapshot.status);
        }
      },
    });
    return { rateKeeper: keeper, lastPayload };
  });

  useEffect(() => {
    let active = true;
    // 첫 조회도 rate keeper를 거쳐, 그동안 저장하면 이 결과를 기다린다.
    void rateKeeper.refresh()
      .then((snapshot) => {
        if (!active) return;
        const payload = lastPayload.current ?? {};
        const rates = snapshot.ratesToKrw;
        const isLocalQaMode = process.env.NODE_ENV !== "production" && payload.supabaseConfigured === false;
        const savedCurrency = isLocalQaMode ? readLocalQaCurrency() : null;
        const selected = savedCurrency && rates[savedCurrency]
          ? savedCurrency
          : isCurrencyCode(payload.selectedCurrency) && rates[payload.selectedCurrency]
            ? payload.selectedCurrency
            : "VND";
        setSelectedCurrency(selected);
        setLocalQaMode(isLocalQaMode);
        setQaRatesSnapshot(false);
        setSettingsError("");
      })
      .catch(async (error) => {
        if (active) {
          setSettingsError(error instanceof Error ? error.message : "설정을 불러오지 못했습니다.");
          if (process.env.NODE_ENV !== "production") {
            // 개발 전용 환율표는 운영 번들에 넣지 않도록 필요할 때만 불러온다.
            const { LOCAL_QA_RATES_TO_KRW } = await import("@/lib/fx/local-qa-rate-snapshot");
            if (!active) return;
            const rates = { ...LOCAL_QA_RATES_TO_KRW };
            qaSnapshotRef.current = { ratesToKrw: rates, status: "이상", stale: false };
            rateKeeper.accept(qaSnapshotRef.current);
            const savedCurrency = readLocalQaCurrency();
            setSelectedCurrency(savedCurrency && rates[savedCurrency] ? savedCurrency : "VND");
            setLocalQaMode(true);
            setQaRatesSnapshot(true);
          }
        }
      }).finally(() => {
        if (active) setLoadingSettings(false);
      });
    return () => { active = false; };
  }, [lastPayload, rateKeeper]);

  const refreshRates = useCallback(() => {
    // 갱신 중에 다시 눌러도 같은 요청을 공유한다(중복 탭이 실패로 표시되지 않게).
    return rateKeeper.refresh()
      .then((snapshot) => {
        setSettingsError("");
        // 외부 API 실패·지연으로 직전 환율을 받은 경우는 "갱신 완료"가 아니다.
        return !snapshot.stale;
      })
      .catch(() => false);
  }, [rateKeeper]);

  const refreshRatesOnOpen = useCallback(() => rateKeeper.refreshOnOpen(), [rateKeeper]);

  const ratesForSaving = useCallback(async () => {
    // 로컬 QA 스냅샷(개발 환경에서 설정 조회 실패)은 서버 환율이 없으므로 그대로 쓴다.
    if (qaSnapshotRef.current) return qaSnapshotRef.current;
    return rateKeeper.ratesForSaving();
  }, [rateKeeper]);

  // 설치형 앱은 며칠씩 백그라운드에 남아 있다. 다시 보일 때 오래된 환율이면 새로 받는다.
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") rateKeeper.refreshIfOld();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [rateKeeper]);

  // 통화 목록은 환율 값이 아니라 통화 코드 구성에만 달려 있다. 코드 구성이 같으면 이름을 다시 만들지 않는다.
  const currencyCodesKey = useMemo(() => Object.keys(ratesToKrw)
    .filter((code) => isCurrencyCode(code) && !EXCLUDED_CURRENCIES.has(code))
    .sort((left, right) => left.localeCompare(right))
    .join(","), [ratesToKrw]);
  const currencyOptions = useMemo(() => {
    const ko = new Intl.DisplayNames(["ko"], { type: "currency" });
    const en = new Intl.DisplayNames(["en"], { type: "currency" });
    return (currencyCodesKey ? currencyCodesKey.split(",") : []).map((code) => ({
      code,
      nameKo: ko.of(code) ?? code,
      nameEn: en.of(code) ?? code,
    }));
  }, [currencyCodesKey]);

  const updateSelectedCurrency = useCallback(async (currency: CurrencyCode) => {
    if (!currencyOptions.some((option) => option.code === currency)) {
      throw new Error("현재 지원하지 않는 통화입니다.");
    }
    if (localQaMode) {
      window.localStorage.setItem(LOCAL_QA_CURRENCY_KEY, currency);
      setSelectedCurrency(currency);
      setSelectedCurrencyVersion((version) => version + 1);
      setSettingsError("");
      return;
    }
    const result = await requestApi("/api/settings", jsonRequest("PATCH", { selectedCurrency: currency }));
    if (result.kind === "noResponse" || !result.ok) {
      throw new Error(result.kind === "response" ? apiErrorMessage(result.payload, "통화 설정을 저장하지 못했습니다.") : "통화 설정을 저장하지 못했습니다.");
    }
    // 쓰기는 2xx면 저장된 것으로 본다. 본문을 못 읽으면 요청한 통화를 쓴다(Task 96).
    const saved = result.payload.selectedCurrency;
    setSelectedCurrency(isCurrencyCode(saved) ? saved : currency);
    setSelectedCurrencyVersion((version) => version + 1);
    setSettingsError("");
  }, [currencyOptions, localQaMode]);

  const value = useMemo(() => ({
    selectedCurrency,
    selectedCurrencyVersion,
    currencyOptions,
    localQaMode,
    qaRatesSnapshot,
    ratesToKrw,
    rateStatus,
    loadingSettings,
    refreshingRates,
    settingsError,
    updateSelectedCurrency,
    refreshRates,
    refreshRatesOnOpen,
    ratesForSaving,
  }), [currencyOptions, loadingSettings, localQaMode, qaRatesSnapshot, rateStatus, ratesToKrw, refreshingRates, refreshRates, refreshRatesOnOpen, ratesForSaving, selectedCurrency, selectedCurrencyVersion, settingsError, updateSelectedCurrency]);

  return <AppSettingsContext.Provider value={value}>{children}</AppSettingsContext.Provider>;
}

function readLocalQaCurrency() {
  try {
    const stored = window.localStorage.getItem(LOCAL_QA_CURRENCY_KEY);
    return isCurrencyCode(stored) ? stored : null;
  } catch {
    return null;
  }
}

async function fetchSettingsPayload() {
  // 응답이 없거나 본문을 못 읽어도 브라우저 영어 오류 대신 화면 문구를 쓴다(Task 96).
  const fallback = "설정을 불러오지 못했습니다.";
  const result = await requestApi("/api/settings", { cache: "no-store" });
  if (result.kind === "noResponse") throw new Error(fallback);
  if (!result.ok) throw new Error(apiErrorMessage(result.payload, fallback));
  const payload = result.payload as SettingsPayload;
  // 2xx라도 환율이 없으면 읽지 못한 것으로 본다(KRW만 남은 환율로 계산하지 않게).
  if (typeof payload.vndToKrw !== "string") throw new Error(fallback);
  return payload;
}

function toRatesToKrw(payload: SettingsPayload) {
  const rates = { ...(payload.ratesToKrw ?? {}) };
  if (payload.vndToKrw) rates.VND = payload.vndToKrw;
  if (payload.usdToKrw) rates.USD = payload.usdToKrw;
  rates.KRW = "1";
  return rates;
}

export function useAppSettings() {
  const value = useContext(AppSettingsContext);
  if (!value) throw new Error("AppSettingsProvider 안에서 사용해야 합니다.");
  return value;
}

function sameRates(left: Record<string, string>, right: Record<string, string>) {
  if (left === right) return true;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every((key) => left[key] === right[key]);
}
