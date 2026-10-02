"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { apiExchangeRateProvider } from "@/lib/fx/api-provider";
import {
  calculateExchangeGainLoss,
  formatExpectedRatePerHundredVnd,
  formatRatePerHundredVnd,
  sanitizeRatePerHundredInput,
} from "@/lib/fx/exchange-gain-loss";
import { formatUsdToKrwRate } from "@/lib/fx/exchange-rate-display";
import type { ExchangeRateSnapshot } from "@/lib/fx/exchange-rate";
import {
  calculateLinkedExchangeAmounts,
  formatIntegerAmount,
  formatUsdAmount,
  sanitizeIntegerInput,
  sanitizeUsdInput,
} from "@/lib/fx/money";
import type { LinkedExchangeAmounts, LinkedExchangeInputCurrency } from "@/lib/fx/money";

const EMPTY_LINKED_AMOUNTS: LinkedExchangeAmounts = {
  amountVnd: "",
  amountKrw: "",
  amountUsd: "",
};

export function useExchangeCalculator() {
  const editedRatesRef = useRef({ current: false, expected: false });
  const latestInputRef = useRef<{
    activeCurrency: LinkedExchangeInputCurrency | null;
    inputAmount: string;
  }>({
    activeCurrency: null,
    inputAmount: "",
  });
  const [quote, setQuote] = useState<ExchangeRateSnapshot | null>(null);
  const [loadingRates, setLoadingRates] = useState(true);
  const [activeCurrency, setActiveCurrency] = useState<LinkedExchangeInputCurrency | null>(null);
  const [linkedAmounts, setLinkedAmounts] = useState<LinkedExchangeAmounts>(EMPTY_LINKED_AMOUNTS);
  const [fxAmountVnd, setFxAmountVnd] = useState("");
  const [currentRate, setCurrentRate] = useState("");
  const [expectedRate, setExpectedRate] = useState("");

  useEffect(() => {
    let isMounted = true;

    apiExchangeRateProvider
      .getExchangeRates()
      .then((nextQuote) => {
        if (!isMounted) {
          return;
        }

        setQuote(nextQuote);
        const nextDisplayRate = formatRatePerHundredVnd(nextQuote.vndToKrw);
        if (!editedRatesRef.current.current) setCurrentRate(nextDisplayRate);
        if (!editedRatesRef.current.expected) setExpectedRate(formatExpectedRatePerHundredVnd(nextDisplayRate));

        const latest = latestInputRef.current;
        if (latest.activeCurrency && latest.inputAmount) {
          setLinkedAmounts(calculateLinkedExchangeAmounts(
            latest.activeCurrency,
            latest.inputAmount,
            nextQuote.vndToKrw,
            nextQuote.usdToKrw,
          ));
        }
      })
      .catch(() => {
        if (isMounted) {
          setQuote(null);
          if (!editedRatesRef.current.current) setCurrentRate("");
          if (!editedRatesRef.current.expected) setExpectedRate("");
        }
      })
      .finally(() => {
        if (isMounted) {
          setLoadingRates(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const formattedAmountVnd = useMemo(
    () => formatIntegerAmount(linkedAmounts.amountVnd),
    [linkedAmounts.amountVnd],
  );
  const formattedAmountKrw = useMemo(
    () => formatIntegerAmount(linkedAmounts.amountKrw),
    [linkedAmounts.amountKrw],
  );
  const formattedAmountUsd = useMemo(
    () => formatUsdAmount(linkedAmounts.amountUsd),
    [linkedAmounts.amountUsd],
  );
  const formattedFxAmountVnd = useMemo(() => formatIntegerAmount(fxAmountVnd), [fxAmountVnd]);
  const displayVndRate = useMemo(() => formatRatePerHundredVnd(quote?.vndToKrw), [quote]);
  const displayUsdRate = useMemo(() => formatUsdToKrwRate(quote?.usdToKrw), [quote]);
  const exchangeGainLoss = useMemo(
    () => calculateExchangeGainLoss(fxAmountVnd, currentRate, expectedRate),
    [currentRate, expectedRate, fxAmountVnd],
  );

  function handleVndChange(value: string) {
    updateLinkedAmounts("VND", sanitizeIntegerInput(value));
  }

  function handleUsdChange(value: string) {
    updateLinkedAmounts("USD", sanitizeUsdInput(value));
  }

  function handleKrwChange(value: string) {
    updateLinkedAmounts("KRW", sanitizeIntegerInput(value));
  }

  function updateLinkedAmounts(inputCurrency: LinkedExchangeInputCurrency, nextAmount: string) {
    latestInputRef.current = {
      activeCurrency: nextAmount ? inputCurrency : null,
      inputAmount: nextAmount,
    };
    setActiveCurrency(nextAmount ? inputCurrency : null);

    if (!nextAmount) {
      setLinkedAmounts(EMPTY_LINKED_AMOUNTS);
      return;
    }

    if (!quote) {
      setLinkedAmounts({
        amountVnd: inputCurrency === "VND" ? nextAmount : "",
        amountKrw: inputCurrency === "KRW" ? nextAmount : "",
        amountUsd: inputCurrency === "USD" ? nextAmount : "",
      });
      return;
    }

    setLinkedAmounts(calculateLinkedExchangeAmounts(
      inputCurrency,
      nextAmount,
      quote.vndToKrw,
      quote.usdToKrw,
    ));
  }

  return {
    activeCurrency,
    hasRefreshDraft: Boolean(formattedAmountVnd || formattedAmountUsd || formattedAmountKrw || fxAmountVnd
      || currentRate !== (quote ? formatRatePerHundredVnd(quote.vndToKrw) : "")
      || expectedRate !== (quote ? formatExpectedRatePerHundredVnd(formatRatePerHundredVnd(quote.vndToKrw)) : "")),
    currentRate,
    displayUsdRate,
    displayVndRate,
    exchangeGainLoss,
    expectedRate,
    formattedAmountUsd,
    formattedAmountVnd,
    formattedFxAmountVnd,
    formattedAmountKrw,
    handleCurrentRateChange: (value: string) => {
      editedRatesRef.current.current = true;
      setCurrentRate(sanitizeRatePerHundredInput(value));
    },
    handleExpectedRateChange: (value: string) => {
      editedRatesRef.current.expected = true;
      setExpectedRate(sanitizeRatePerHundredInput(value));
    },
    handleFxAmountVndChange: (value: string) => setFxAmountVnd(sanitizeIntegerInput(value)),
    handleUsdChange,
    handleKrwChange,
    handleVndChange,
    loadingRates,
    usdRateStatus: quote?.usdStatus ?? "이상",
    vndRateStatus: quote?.status ?? "이상",
  };
}
