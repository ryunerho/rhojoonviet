"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { useAppSettings } from "@/components/settings/app-settings-provider";
import {
  calculateExchangeGainLoss,
  formatExpectedRate,
  sanitizeRateInput,
} from "@/lib/fx/exchange-gain-loss";
import { formatCurrencyToKrwRate, getRateDisplayUnitCount } from "@/lib/fx/exchange-rate-display";
import { sanitizeCurrencyAmount } from "@/lib/fx/currency";
import {
  convertCurrencyToKrw,
  convertKrwToCurrency,
  convertKrwToUsd,
  convertUsdToKrw,
  formatCurrencyInput,
  formatIntegerAmount,
  formatUsdAmount,
  sanitizeIntegerInput,
  sanitizeUsdInput,
} from "@/lib/fx/money";
import type { CurrencyCode } from "@/lib/fx/currency";

type LinkedAmounts = { amountSelected: string; amountKrw: string; amountUsd: string };
const EMPTY_LINKED_AMOUNTS: LinkedAmounts = { amountSelected: "", amountKrw: "", amountUsd: "" };

export function useExchangeCalculator() {
  const { selectedCurrency, ratesToKrw, rateStatus, loadingSettings, refreshingRates, refreshRates } = useAppSettings();
  const editedRatesRef = useRef({ current: false, expected: false });
  const latestInputRef = useRef<{ activeCurrency: CurrencyCode | "USD" | "KRW" | null; inputAmount: string }>({
    activeCurrency: null,
    inputAmount: "",
  });
  const selectedCurrencyRef = useRef(selectedCurrency);
  const [activeCurrency, setActiveCurrency] = useState<CurrencyCode | "USD" | "KRW" | null>(null);
  const [linkedAmounts, setLinkedAmounts] = useState<LinkedAmounts>(EMPTY_LINKED_AMOUNTS);
  const [fxAmount, setFxAmount] = useState("");
  const [currentRate, setCurrentRate] = useState("");
  const [expectedRate, setExpectedRate] = useState("");
  const selectedRate = ratesToKrw[selectedCurrency];
  const usdRate = ratesToKrw.USD;

  useEffect(() => {
    const currencyChanged = selectedCurrencyRef.current !== selectedCurrency;
    if (currencyChanged) {
      selectedCurrencyRef.current = selectedCurrency;
      editedRatesRef.current = { current: false, expected: false };
      latestInputRef.current = { activeCurrency: null, inputAmount: "" };
      setActiveCurrency(null);
      setLinkedAmounts(EMPTY_LINKED_AMOUNTS);
      setFxAmount("");
    }
    const displayRate = formatCurrencyToKrwRate(selectedRate);
    if (!editedRatesRef.current.current) setCurrentRate(displayRate);
    if (!editedRatesRef.current.expected) setExpectedRate(formatExpectedRate(displayRate));
    const latest = latestInputRef.current;
    if (!currencyChanged && latest.activeCurrency && latest.inputAmount) {
      setLinkedAmounts(calculateAmounts(latest.activeCurrency, latest.inputAmount, selectedCurrency, ratesToKrw));
    }
  }, [ratesToKrw, selectedCurrency, selectedRate]);

  const formattedAmountSelected = useMemo(
    () => formatCurrencyInput(linkedAmounts.amountSelected, selectedCurrency),
    [linkedAmounts.amountSelected, selectedCurrency],
  );
  const formattedAmountKrw = useMemo(() => formatIntegerAmount(linkedAmounts.amountKrw), [linkedAmounts.amountKrw]);
  const formattedAmountUsd = useMemo(() => formatUsdAmount(linkedAmounts.amountUsd), [linkedAmounts.amountUsd]);
  const formattedFxAmount = useMemo(() => formatCurrencyInput(fxAmount, selectedCurrency), [fxAmount, selectedCurrency]);
  const displaySelectedRate = useMemo(() => formatCurrencyToKrwRate(selectedRate), [selectedRate]);
  const displayUsdRate = useMemo(() => formatCurrencyToKrwRate(usdRate ?? null), [usdRate]);
  const exchangeGainLoss = useMemo(
    () => calculateExchangeGainLoss(fxAmount, currentRate, expectedRate, selectedCurrency, getRateDisplayUnitCount(selectedRate)),
    [currentRate, expectedRate, fxAmount, selectedCurrency, selectedRate],
  );

  function handleSelectedChange(value: string) {
    updateLinkedAmounts(selectedCurrency, sanitizeCurrencyAmount(value, selectedCurrency));
  }
  function handleUsdChange(value: string) {
    updateLinkedAmounts("USD", sanitizeUsdInput(value));
  }
  function handleKrwChange(value: string) {
    updateLinkedAmounts("KRW", sanitizeIntegerInput(value));
  }
  function updateLinkedAmounts(currency: CurrencyCode | "USD" | "KRW", amount: string) {
    latestInputRef.current = { activeCurrency: amount ? currency : null, inputAmount: amount };
    setActiveCurrency(amount ? currency : null);
    setLinkedAmounts(amount
      ? calculateAmounts(currency, amount, selectedCurrency, ratesToKrw)
      : EMPTY_LINKED_AMOUNTS);
  }

  return {
    activeCurrency,
    hasRefreshDraft: Boolean(formattedAmountSelected || formattedAmountUsd || formattedAmountKrw || fxAmount
      || currentRate !== formatCurrencyToKrwRate(selectedRate)
      || expectedRate !== formatExpectedRate(formatCurrencyToKrwRate(selectedRate))),
    currentRate,
    displayUsdRate,
    displaySelectedRate,
    exchangeGainLoss,
    expectedRate,
    formattedAmountUsd,
    formattedAmountSelected,
    formattedFxAmount,
    formattedAmountKrw,
    handleCurrentRateChange: (value: string) => {
      editedRatesRef.current.current = true;
      setCurrentRate(sanitizeRateInput(value));
    },
    handleExpectedRateChange: (value: string) => {
      editedRatesRef.current.expected = true;
      setExpectedRate(sanitizeRateInput(value));
    },
    handleFxAmountChange: (value: string) => setFxAmount(sanitizeCurrencyAmount(value, selectedCurrency)),
    handleUsdChange,
    handleKrwChange,
    handleSelectedChange,
    // 금액 지우기 (Task 79): 연결된 금액을 모두 비우고 잠금을 푼다. 환율·환차익 칸은 그대로.
    clearLinkedAmounts: () => updateLinkedAmounts(selectedCurrency, ""),
    loadingRates: loadingSettings,
    refreshingRates,
    refreshRates,
    usdRateStatus: rateStatus,
    selectedRateStatus: rateStatus,
    selectedCurrency,
  };
}

function calculateAmounts(
  inputCurrency: CurrencyCode | "USD" | "KRW",
  inputAmount: string,
  selectedCurrency: CurrencyCode,
  ratesToKrw: Record<string, string>,
): LinkedAmounts {
  let amountKrw = "";
  if (inputCurrency === "KRW") amountKrw = sanitizeIntegerInput(inputAmount);
  else if (inputCurrency === "USD" && ratesToKrw.USD) amountKrw = convertUsdToKrw(inputAmount, ratesToKrw.USD);
  else if (ratesToKrw[inputCurrency]) amountKrw = convertCurrencyToKrw(inputAmount, inputCurrency, ratesToKrw[inputCurrency]);
  if (!amountKrw) {
    return {
      amountSelected: inputCurrency === selectedCurrency ? inputAmount : "",
      amountKrw: inputCurrency === "KRW" ? inputAmount : "",
      amountUsd: inputCurrency === "USD" ? inputAmount : "",
    };
  }
  return {
    amountSelected: inputCurrency === selectedCurrency
      ? inputAmount
      : selectedCurrency === "KRW"
        ? amountKrw
        : convertKrwToCurrency(amountKrw, selectedCurrency, ratesToKrw[selectedCurrency] ?? "1"),
    amountKrw,
    amountUsd: inputCurrency === "USD"
      ? inputAmount
      : ratesToKrw.USD ? convertKrwToUsd(amountKrw, ratesToKrw.USD) : "",
  };
}
