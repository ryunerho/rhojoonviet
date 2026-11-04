"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { isCurrencyCode, type CurrencyCode } from "@/lib/fx/currency";
import type { ExchangeRateStatus } from "@/lib/fx/exchange-rate";
import { LOCAL_QA_RATES_TO_KRW } from "@/lib/fx/local-qa-rate-snapshot";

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
  // 마지막으로 환율을 받은 지 RATE_REFRESH_AFTER_MS가 지났을 때만 다시 받는다(입력 시트를 열 때 사용).
  refreshRatesIfOld: () => void;
};

const AppSettingsContext = createContext<AppSettingsValue | null>(null);
const EXCLUDED_CURRENCIES = new Set(["KPW"]);
const LOCAL_QA_CURRENCY_KEY = "rhojoonviet.local-qa.selected-currency.v1";
// 앱이 백그라운드에 오래 남아 있다가 다시 열려도 옛 환율로 저장하지 않게, 이보다 오래된 환율은 다시 받는다.
// 실측 환율 변동은 하루 약 0.4%라 1분 안의 차이는 무시할 수 있고, 잠깐 다른 앱을 보고 돌아올 때마다 조회하지 않게 한다.
export const RATE_REFRESH_AFTER_MS = 60_000;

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
  const refreshRequestRef = useRef<Promise<boolean> | null>(null);
  // 마지막으로 /api/settings에서 환율을 받은 시각. 0이면 아직 받지 못했다.
  const ratesReceivedAtRef = useRef(0);

  useEffect(() => {
    let active = true;
    void fetchSettingsPayload()
      .then((payload) => {
        if (!active) return;
        const rates = toRatesToKrw(payload);
        const isLocalQaMode = process.env.NODE_ENV !== "production" && payload.supabaseConfigured === false;
        const savedCurrency = isLocalQaMode ? readLocalQaCurrency() : null;
        const selected = savedCurrency && rates[savedCurrency]
          ? savedCurrency
          : isCurrencyCode(payload.selectedCurrency) && rates[payload.selectedCurrency]
            ? payload.selectedCurrency
            : "VND";
        setSelectedCurrency(selected);
        setRatesToKrw(rates);
        ratesReceivedAtRef.current = Date.now();
        setRateStatus(payload.status ?? "이상");
        setLocalQaMode(isLocalQaMode);
        setQaRatesSnapshot(false);
        setSettingsError("");
      })
      .catch((error) => {
        if (active) {
          setSettingsError(error instanceof Error ? error.message : "설정을 불러오지 못했습니다.");
          if (process.env.NODE_ENV !== "production") {
            const rates = { ...LOCAL_QA_RATES_TO_KRW };
            setRatesToKrw(rates);
            const savedCurrency = readLocalQaCurrency();
            setSelectedCurrency(savedCurrency && rates[savedCurrency] ? savedCurrency : "VND");
            setRateStatus("이상");
            setLocalQaMode(true);
            setQaRatesSnapshot(true);
          }
        }
      }).finally(() => {
        if (active) setLoadingSettings(false);
      });
    return () => { active = false; };
  }, []);

  const refreshRates = useCallback(() => {
    // 갱신 중에 다시 눌러도 같은 요청을 공유한다(중복 탭이 실패로 표시되지 않게).
    if (refreshRequestRef.current) return refreshRequestRef.current;
    setRefreshingRates(true);
    const request = fetchSettingsPayload()
      .then((payload) => {
        setRatesToKrw(toRatesToKrw(payload));
        ratesReceivedAtRef.current = Date.now();
        setRateStatus(payload.status ?? "이상");
        setSettingsError("");
        // 외부 API 실패·지연으로 직전 환율을 받은 경우는 "갱신 완료"가 아니다.
        return payload.stale !== true;
      })
      .catch(() => false)
      .finally(() => {
        refreshRequestRef.current = null;
        setRefreshingRates(false);
      });
    refreshRequestRef.current = request;
    return request;
  }, []);

  const refreshRatesIfOld = useCallback(() => {
    // 첫 조회가 끝나기 전(0)에는 첫 조회 결과를 기다린다.
    if (ratesReceivedAtRef.current === 0) return;
    if (Date.now() - ratesReceivedAtRef.current < RATE_REFRESH_AFTER_MS) return;
    void refreshRates();
  }, [refreshRates]);

  // 설치형 앱은 며칠씩 백그라운드에 남아 있다. 다시 보일 때 오래된 환율이면 새로 받는다.
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") refreshRatesIfOld();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [refreshRatesIfOld]);

  const currencyOptions = useMemo(() => {
    const ko = new Intl.DisplayNames(["ko"], { type: "currency" });
    const en = new Intl.DisplayNames(["en"], { type: "currency" });
    return Object.keys(ratesToKrw)
      .filter((code) => isCurrencyCode(code) && !EXCLUDED_CURRENCIES.has(code))
      .sort((left, right) => left.localeCompare(right))
      .map((code) => ({
        code,
        nameKo: ko.of(code) ?? code,
        nameEn: en.of(code) ?? code,
      }));
  }, [ratesToKrw]);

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
    const response = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ selectedCurrency: currency }),
    });
    const payload = await response.json() as { selectedCurrency?: string; error?: string };
    if (!response.ok || !isCurrencyCode(payload.selectedCurrency)) {
      throw new Error(payload.error ?? "통화 설정을 저장하지 못했습니다.");
    }
    setSelectedCurrency(payload.selectedCurrency);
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
    refreshRatesIfOld,
  }), [currencyOptions, loadingSettings, localQaMode, qaRatesSnapshot, rateStatus, ratesToKrw, refreshingRates, refreshRates, refreshRatesIfOld, selectedCurrency, selectedCurrencyVersion, settingsError, updateSelectedCurrency]);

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
  const response = await fetch("/api/settings", { cache: "no-store" });
  const payload = await response.json() as SettingsPayload & { error?: string };
  if (!response.ok) throw new Error(payload.error ?? "설정을 불러오지 못했습니다.");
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
