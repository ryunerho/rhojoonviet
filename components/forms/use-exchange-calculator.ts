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
  convertKrwToUsd,
  convertKrwToVnd,
  convertUsdToKrw,
  convertVndToKrw,
  formatIntegerAmount,
  formatUsdAmount,
  sanitizeIntegerInput,
  sanitizeUsdInput,
} from "@/lib/fx/money";

type VndPairCurrency = "VND" | "KRW" | null;
type UsdPairCurrency = "USD" | "KRW" | null;

export function useExchangeCalculator() {
  const latestAmountsRef = useRef({
    vndActiveCurrency: null as VndPairCurrency,
    amountVnd: "",
    vndAmountKrw: "",
    usdActiveCurrency: null as UsdPairCurrency,
    amountUsd: "",
    usdAmountKrw: "",
  });
  const [quote, setQuote] = useState<ExchangeRateSnapshot | null>(null);
  const [loadingRates, setLoadingRates] = useState(true);
  const [vndActiveCurrency, setVndActiveCurrency] = useState<VndPairCurrency>(null);
  const [amountVnd, setAmountVnd] = useState("");
  const [vndAmountKrw, setVndAmountKrw] = useState("");
  const [usdActiveCurrency, setUsdActiveCurrency] = useState<UsdPairCurrency>(null);
  const [amountUsd, setAmountUsd] = useState("");
  const [usdAmountKrw, setUsdAmountKrw] = useState("");
  const [fxAmountVnd, setFxAmountVnd] = useState("");
  const [currentRate, setCurrentRate] = useState("");
  const [expectedRate, setExpectedRate] = useState("");

  useEffect(() => {
    latestAmountsRef.current = {
      vndActiveCurrency,
      amountVnd,
      vndAmountKrw,
      usdActiveCurrency,
      amountUsd,
      usdAmountKrw,
    };
  }, [amountUsd, amountVnd, usdActiveCurrency, usdAmountKrw, vndActiveCurrency, vndAmountKrw]);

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
        setCurrentRate(nextDisplayRate);
        setExpectedRate(formatExpectedRatePerHundredVnd(nextDisplayRate));

        const latest = latestAmountsRef.current;
        if (latest.vndActiveCurrency === "VND" && latest.amountVnd) {
          setVndAmountKrw(convertVndToKrw(latest.amountVnd, nextQuote.vndToKrw));
        }
        if (latest.vndActiveCurrency === "KRW" && latest.vndAmountKrw) {
          setAmountVnd(convertKrwToVnd(latest.vndAmountKrw, nextQuote.vndToKrw));
        }
        if (nextQuote.usdToKrw && latest.usdActiveCurrency === "USD" && latest.amountUsd) {
          setUsdAmountKrw(convertUsdToKrw(latest.amountUsd, nextQuote.usdToKrw));
        }
        if (nextQuote.usdToKrw && latest.usdActiveCurrency === "KRW" && latest.usdAmountKrw) {
          setAmountUsd(convertKrwToUsd(latest.usdAmountKrw, nextQuote.usdToKrw));
        }
      })
      .catch(() => {
        if (isMounted) {
          setQuote(null);
          setCurrentRate("");
          setExpectedRate("");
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

  const formattedAmountVnd = useMemo(() => formatIntegerAmount(amountVnd), [amountVnd]);
  const formattedVndAmountKrw = useMemo(() => formatIntegerAmount(vndAmountKrw), [vndAmountKrw]);
  const formattedAmountUsd = useMemo(() => formatUsdAmount(amountUsd), [amountUsd]);
  const formattedUsdAmountKrw = useMemo(() => formatIntegerAmount(usdAmountKrw), [usdAmountKrw]);
  const formattedFxAmountVnd = useMemo(() => formatIntegerAmount(fxAmountVnd), [fxAmountVnd]);
  const displayVndRate = useMemo(() => formatRatePerHundredVnd(quote?.vndToKrw), [quote]);
  const displayUsdRate = useMemo(() => formatUsdToKrwRate(quote?.usdToKrw), [quote]);
  const exchangeGainLoss = useMemo(
    () => calculateExchangeGainLoss(fxAmountVnd, currentRate, expectedRate),
    [currentRate, expectedRate, fxAmountVnd],
  );

  function handleVndChange(value: string) {
    const nextAmount = sanitizeIntegerInput(value);
    setAmountVnd(nextAmount);

    if (!nextAmount) {
      setVndActiveCurrency(null);
      setVndAmountKrw("");
      return;
    }

    setVndActiveCurrency("VND");
    setVndAmountKrw(quote ? convertVndToKrw(nextAmount, quote.vndToKrw) : "");
  }

  function handleVndKrwChange(value: string) {
    const nextAmount = sanitizeIntegerInput(value);
    setVndAmountKrw(nextAmount);

    if (!nextAmount) {
      setVndActiveCurrency(null);
      setAmountVnd("");
      return;
    }

    setVndActiveCurrency("KRW");
    setAmountVnd(quote ? convertKrwToVnd(nextAmount, quote.vndToKrw) : "");
  }

  function handleUsdChange(value: string) {
    const nextAmount = sanitizeUsdInput(value);
    setAmountUsd(nextAmount);

    if (!nextAmount) {
      setUsdActiveCurrency(null);
      setUsdAmountKrw("");
      return;
    }

    setUsdActiveCurrency("USD");
    setUsdAmountKrw(quote?.usdToKrw ? convertUsdToKrw(nextAmount, quote.usdToKrw) : "");
  }

  function handleUsdKrwChange(value: string) {
    const nextAmount = sanitizeIntegerInput(value);
    setUsdAmountKrw(nextAmount);

    if (!nextAmount) {
      setUsdActiveCurrency(null);
      setAmountUsd("");
      return;
    }

    setUsdActiveCurrency("KRW");
    setAmountUsd(quote?.usdToKrw ? convertKrwToUsd(nextAmount, quote.usdToKrw) : "");
  }

  return {
    currentRate,
    displayUsdRate,
    displayVndRate,
    exchangeGainLoss,
    expectedRate,
    formattedAmountUsd,
    formattedAmountVnd,
    formattedFxAmountVnd,
    formattedUsdAmountKrw,
    formattedVndAmountKrw,
    handleCurrentRateChange: (value: string) => setCurrentRate(sanitizeRatePerHundredInput(value)),
    handleExpectedRateChange: (value: string) => setExpectedRate(sanitizeRatePerHundredInput(value)),
    handleFxAmountVndChange: (value: string) => setFxAmountVnd(sanitizeIntegerInput(value)),
    handleUsdChange,
    handleUsdKrwChange,
    handleVndChange,
    handleVndKrwChange,
    loadingRates,
    usdActiveCurrency,
    usdRateStatus: quote?.usdStatus ?? "이상",
    vndActiveCurrency,
    vndRateStatus: quote?.status ?? "이상",
  };
}
