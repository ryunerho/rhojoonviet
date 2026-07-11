"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { invalidateMonthlyTransactionsCache } from "@/components/transactions/use-monthly-transactions";
import { usePwa } from "@/components/pwa/pwa-provider";
import { apiExchangeRateProvider } from "@/lib/fx/api-provider";
import type { CurrencyCode } from "@/lib/fx/currency";
import {
  calculateExchangeGainLoss,
  formatExpectedRatePerHundredVnd,
  formatRatePerHundredVnd,
  sanitizeRatePerHundredInput,
} from "@/lib/fx/exchange-gain-loss";
import type { ExchangeRateQuote, ExchangeRateStatus } from "@/lib/fx/exchange-rate";
import {
  convertKrwToVnd,
  convertVndToKrw,
  formatIntegerAmount,
  sanitizeIntegerInput,
} from "@/lib/fx/money";
import type { SpendingCategory, TransactionDraft } from "@/types/transactions";

type FormErrors = Partial<Record<"amount" | "category" | "spentDate", string>>;

type SaveState =
  | { type: "idle"; message: "" }
  | { type: "success"; message: string }
  | { type: "error"; message: string };

type UseSpendingFormOptions = {
  initialSpentDate?: string;
  onSaved?: (spentDate: string) => Promise<void> | void;
  onQueued?: (spentDate: string) => Promise<void> | void;
  showSavedPopupOnSuccess?: boolean;
};

const today = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");

  return `${year}-${month}-${day}`;
};

export function useSpendingForm({
  initialSpentDate = today(),
  onQueued,
  onSaved,
  showSavedPopupOnSuccess = true,
}: UseSpendingFormOptions = {}) {
  const { isOnline, outboxSupported, queueTransaction } = usePwa();
  const submitLockedRef = useRef(false);
  const latestAmountRef = useRef<{
    activeCurrency: CurrencyCode | null;
    amountVnd: string;
    amountKrw: string;
  }>({
    activeCurrency: null,
    amountVnd: "",
    amountKrw: "",
  });
  const [activeCurrency, setActiveCurrency] = useState<CurrencyCode | null>(null);
  const [amountVnd, setAmountVnd] = useState("");
  const [amountKrw, setAmountKrw] = useState("");
  const [category, setCategory] = useState<SpendingCategory>("식비");
  const [spentDate, setSpentDate] = useState(initialSpentDate);
  const [memo, setMemo] = useState("");
  const [quote, setQuote] = useState<ExchangeRateQuote | null>(null);
  const [rateStatus, setRateStatus] = useState<ExchangeRateStatus>("이상");
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>({ type: "idle", message: "" });
  const [showSavedPopup, setShowSavedPopup] = useState(false);
  const [fxAmountVnd, setFxAmountVnd] = useState("");
  const [currentRate, setCurrentRate] = useState("");
  const [expectedRate, setExpectedRate] = useState("");

  useEffect(() => {
    latestAmountRef.current = {
      activeCurrency,
      amountVnd,
      amountKrw,
    };
  }, [activeCurrency, amountVnd, amountKrw]);

  useEffect(() => {
    let isMounted = true;

    apiExchangeRateProvider
      .getVndKrwRate()
      .then((nextQuote) => {
        if (!isMounted) {
          return;
        }

        setQuote(nextQuote);
        setRateStatus(nextQuote.status);
        const nextDisplayRate = formatRatePerHundredVnd(nextQuote.vndToKrw);
        setCurrentRate(nextDisplayRate);
        setExpectedRate(formatExpectedRatePerHundredVnd(nextDisplayRate));

        const latestAmount = latestAmountRef.current;
        if (latestAmount.activeCurrency === "VND" && latestAmount.amountVnd) {
          setAmountKrw(convertVndToKrw(latestAmount.amountVnd, nextQuote.vndToKrw));
        }

        if (latestAmount.activeCurrency === "KRW" && latestAmount.amountKrw) {
          setAmountVnd(convertKrwToVnd(latestAmount.amountKrw, nextQuote.vndToKrw));
        }
      })
      .catch(() => {
        if (!isMounted) {
          return;
        }

        setQuote(null);
        setRateStatus("이상");
        setCurrentRate("");
        setExpectedRate("");
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const inputAmount = activeCurrency === "KRW" ? amountKrw : amountVnd;
  const canSubmit = !saving
    && Boolean(activeCurrency && inputAmount && spentDate)
    && (isOnline ? Boolean(quote) : outboxSupported);

  const formattedVnd = useMemo(() => formatIntegerAmount(amountVnd), [amountVnd]);
  const formattedKrw = useMemo(() => formatIntegerAmount(amountKrw), [amountKrw]);
  const displayRate = useMemo(() => formatRatePerHundredVnd(quote?.vndToKrw), [quote]);
  const formattedFxAmountVnd = useMemo(() => formatIntegerAmount(fxAmountVnd), [fxAmountVnd]);
  const exchangeGainLoss = useMemo(
    () => calculateExchangeGainLoss(fxAmountVnd, currentRate, expectedRate),
    [currentRate, expectedRate, fxAmountVnd],
  );

  function handleVndChange(value: string) {
    const nextAmount = sanitizeIntegerInput(value);
    setAmountVnd(nextAmount);
    setSaveState({ type: "idle", message: "" });
    setErrors((prev) => ({ ...prev, amount: undefined }));

    if (!nextAmount) {
      setActiveCurrency(null);
      setAmountKrw("");
      return;
    }

    setActiveCurrency("VND");
    setAmountKrw(quote ? convertVndToKrw(nextAmount, quote.vndToKrw) : "");
  }

  function handleKrwChange(value: string) {
    const nextAmount = sanitizeIntegerInput(value);
    setAmountKrw(nextAmount);
    setSaveState({ type: "idle", message: "" });
    setErrors((prev) => ({ ...prev, amount: undefined }));

    if (!nextAmount) {
      setActiveCurrency(null);
      setAmountVnd("");
      return;
    }

    setActiveCurrency("KRW");
    setAmountVnd(quote ? convertKrwToVnd(nextAmount, quote.vndToKrw) : "");
  }

  function handleCategoryChange(nextCategory: SpendingCategory) {
    setCategory(nextCategory);
    setErrors((prev) => ({ ...prev, category: undefined }));
  }

  function handleSpentDateChange(nextSpentDate: string) {
    setSpentDate(nextSpentDate);
    setErrors((prev) => ({ ...prev, spentDate: undefined }));
  }

  function handleFxAmountVndChange(value: string) {
    setFxAmountVnd(sanitizeIntegerInput(value));
  }

  function handleCurrentRateChange(value: string) {
    setCurrentRate(sanitizeRatePerHundredInput(value));
  }

  function handleExpectedRateChange(value: string) {
    setExpectedRate(sanitizeRatePerHundredInput(value));
  }

  function validateForm() {
    const nextErrors: FormErrors = {};

    if (!inputAmount) {
      nextErrors.amount = "사용금액을 입력해 주세요.";
    }

    if (!spentDate) {
      nextErrors.spentDate = "소비일자를 선택해 주세요.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitLockedRef.current || saving) {
      return;
    }

    submitLockedRef.current = true;
    setSaveState({ type: "idle", message: "" });

    if (!validateForm()) {
      submitLockedRef.current = false;
      setSaveState({ type: "error", message: "필수값을 확인해 주세요." });
      return;
    }

    if (!activeCurrency) {
      submitLockedRef.current = false;
      setSaveState({ type: "error", message: "입력 통화를 확인해 주세요." });
      return;
    }

    const clientTransactionId = typeof crypto?.randomUUID === "function"
      ? crypto.randomUUID()
      : undefined;
    const savedDate = spentDate;
    const offlineDraft = clientTransactionId ? {
      clientTransactionId,
      spentDate,
      category,
      inputCurrency: activeCurrency,
      inputAmount: activeCurrency === "VND" ? amountVnd : amountKrw,
      memo: memo.trim() || null,
    } : null;

    async function saveToOutbox() {
      if (!offlineDraft || !outboxSupported) {
        throw new Error("이 브라우저에서는 오프라인 저장소를 사용할 수 없습니다.");
      }

      await queueTransaction(offlineDraft);
      setActiveCurrency(null);
      setAmountVnd("");
      setAmountKrw("");
      setMemo("");
      setErrors({});
      setSaveState({
        type: "success",
        message: "기기에 보관했습니다. 연결 후 환율을 적용해 자동 저장합니다.",
      });
      await onQueued?.(savedDate);
    }

    if (!isOnline || !navigator.onLine) {
      setSaving(true);

      try {
        await saveToOutbox();
      } catch (error) {
        setSaveState({
          type: "error",
          message: error instanceof Error ? error.message : "오프라인 저장에 실패했습니다.",
        });
      } finally {
        setSaving(false);
        submitLockedRef.current = false;
      }

      return;
    }

    if (!quote) {
      submitLockedRef.current = false;
      setSaveState({ type: "error", message: "환율 상태를 확인해 주세요." });
      return;
    }

    const draft: TransactionDraft = {
      ...(clientTransactionId ? { clientTransactionId } : {}),
      spentDate,
      category,
      amountVnd,
      amountKrw,
      inputCurrency: activeCurrency,
      inputAmount: activeCurrency === "VND" ? amountVnd : amountKrw,
      vndToKrw: quote.vndToKrw,
      exchangeRateStatus: quote.status,
      memo: memo.trim() || null,
    };

    setSaving(true);
    let responseReceived = false;

    try {
      const response = await fetch("/api/transactions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(draft),
      });
      responseReceived = true;

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? "저장에 실패했습니다.");
      }

      invalidateMonthlyTransactionsCache();

      if (showSavedPopupOnSuccess) {
        setShowSavedPopup(true);
      }

      setSaveState({ type: "idle", message: "" });
      setActiveCurrency(null);
      setAmountVnd("");
      setAmountKrw("");
      setMemo("");
      setErrors({});
      await onSaved?.(savedDate);
    } catch (error) {
      if (!responseReceived && offlineDraft && outboxSupported) {
        try {
          await saveToOutbox();
          return;
        } catch (queueError) {
          setSaveState({
            type: "error",
            message: queueError instanceof Error ? queueError.message : "오프라인 저장에 실패했습니다.",
          });
          return;
        }
      }

      setSaveState({
        type: "error",
        message: error instanceof Error ? error.message : "저장에 실패했습니다.",
      });
    } finally {
      setSaving(false);
      submitLockedRef.current = false;
    }
  }

  return {
    activeCurrency,
    canSubmit,
    category,
    currentRate,
    displayRate,
    errors,
    exchangeGainLoss,
    expectedRate,
    formattedFxAmountVnd,
    formattedKrw,
    formattedVnd,
    handleCategoryChange,
    handleCurrentRateChange,
    handleExpectedRateChange,
    handleFxAmountVndChange,
    handleKrwChange,
    handleSpentDateChange,
    handleSubmit,
    handleVndChange,
    memo,
    offlineMode: !isOnline,
    rateStatus,
    saveState,
    saving,
    setMemo,
    setShowSavedPopup,
    showSavedPopup,
    spentDate,
  };
}
