"use client";

import { useMemo, useState } from "react";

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

type LinkedInput = { currency: CurrencyCode | "USD" | "KRW"; amount: string };

export function useExchangeCalculator() {
  const { selectedCurrency, ratesToKrw, rateStatus, loadingSettings, refreshingRates, refreshRates } = useAppSettings();
  // 사용자가 직접 넣은 값만 state로 둔다. 환율에서 나오는 값(연결 금액·기본 환율 칸)은 아래에서 파생한다.
  const [input, setInput] = useState<LinkedInput | null>(null);
  const [fxAmount, setFxAmount] = useState("");
  // null = 손대지 않음(현재 환율을 따라간다). ""는 사용자가 일부러 비운 칸이다.
  const [editedCurrentRate, setEditedCurrentRate] = useState<string | null>(null);
  const [editedExpectedRate, setEditedExpectedRate] = useState<string | null>(null);
  const [draftCurrency, setDraftCurrency] = useState(selectedCurrency);
  const selectedRate = ratesToKrw[selectedCurrency];
  const usdRate = ratesToKrw.USD;

  // 기준 통화가 바뀌면 입력을 모두 비운다(렌더 중 조정: 이전 통화 금액이 한 번도 그려지지 않는다).
  if (draftCurrency !== selectedCurrency) {
    setDraftCurrency(selectedCurrency);
    setInput(null);
    setFxAmount("");
    setEditedCurrentRate(null);
    setEditedExpectedRate(null);
  }

  const linkedAmounts = useMemo(
    () => (input ? calculateAmounts(input.currency, input.amount, selectedCurrency, ratesToKrw) : EMPTY_LINKED_AMOUNTS),
    [input, ratesToKrw, selectedCurrency],
  );
  const formattedAmountSelected = useMemo(
    () => formatCurrencyInput(linkedAmounts.amountSelected, selectedCurrency),
    [linkedAmounts.amountSelected, selectedCurrency],
  );
  const formattedAmountKrw = useMemo(() => formatIntegerAmount(linkedAmounts.amountKrw), [linkedAmounts.amountKrw]);
  const formattedAmountUsd = useMemo(() => formatUsdAmount(linkedAmounts.amountUsd), [linkedAmounts.amountUsd]);
  const formattedFxAmount = useMemo(() => formatCurrencyInput(fxAmount, selectedCurrency), [fxAmount, selectedCurrency]);
  const displaySelectedRate = useMemo(() => formatCurrencyToKrwRate(selectedRate), [selectedRate]);
  const displayUsdRate = useMemo(() => formatCurrencyToKrwRate(usdRate ?? null), [usdRate]);
  const defaultExpectedRate = useMemo(() => formatExpectedRate(displaySelectedRate), [displaySelectedRate]);
  const currentRate = editedCurrentRate ?? displaySelectedRate;
  const expectedRate = editedExpectedRate ?? defaultExpectedRate;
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
    setInput(amount ? { currency, amount } : null);
  }

  return {
    activeCurrency: input?.currency ?? null,
    hasRefreshDraft: Boolean(formattedAmountSelected || formattedAmountUsd || formattedAmountKrw || fxAmount
      || currentRate !== displaySelectedRate
      || expectedRate !== defaultExpectedRate),
    currentRate,
    displayUsdRate,
    displaySelectedRate,
    exchangeGainLoss,
    expectedRate,
    formattedAmountUsd,
    formattedAmountSelected,
    formattedFxAmount,
    formattedAmountKrw,
    handleCurrentRateChange: (value: string) => setEditedCurrentRate(sanitizeRateInput(value)),
    handleExpectedRateChange: (value: string) => setEditedExpectedRate(sanitizeRateInput(value)),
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
