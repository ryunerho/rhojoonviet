"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { invalidateMonthlyTransactionsCache, applyTransactionToCache } from "@/lib/client/transaction-cache";
import { usePwa } from "@/components/pwa/pwa-provider";
import { useAppSettings } from "@/components/settings/app-settings-provider";
import { formatCurrencyToKrwRate } from "@/lib/fx/exchange-rate-display";
import { BANK_NOTIFICATION_NOT_PENDING } from "@/lib/bank-notification/pending";
import { sanitizeCurrencyAmount, type CurrencyCode } from "@/lib/fx/currency";
import { calculateTransactionAmounts } from "@/lib/fx/transaction-amounts";
import {
  convertCurrencyToKrw,
  formatCurrencyInput,
  formatIntegerAmount,
} from "@/lib/fx/money";
import type { SpendingCategory, TransactionDraft } from "@/types/transactions";

type FormErrors = Partial<Record<"amount" | "category" | "spentDate", string>>;
type SaveState =
  | { type: "idle"; message: "" }
  | { type: "success"; message: string }
  | { type: "error"; message: string };
type UseSpendingFormOptions = {
  initialSpentDate?: string;
  initialAmount?: string;
  initialMemo?: string;
  /** 처음 선택할 카테고리. 없으면 식비. */
  initialCategory?: SpendingCategory;
  /** 설정 통화 대신 이 통화로 입력·저장한다(은행 알림은 VND). */
  fixedInputCurrency?: CurrencyCode;
  /** 분류 대기 알림에서 등록할 때. 온라인에서만 저장하고 오프라인 보관함에 넣지 않는다. */
  bankNotificationId?: string;
  /** 알림이 이미 등록·무시됐다는 응답(409)을 받았을 때. */
  onBankNotificationUnavailable?: (message: string) => Promise<void> | void;
  onSaved?: (spentDate: string) => Promise<void> | void;
  onQueued?: (spentDate: string) => Promise<void> | void;
  showSavedPopupOnSuccess?: boolean;
};

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${`${date.getMonth() + 1}`.padStart(2, "0")}-${`${date.getDate()}`.padStart(2, "0")}`;
};

function convertToKrwOrEmpty(amount: string, currency: string, currencyToKrw: string) {
  try {
    return convertCurrencyToKrw(amount, currency, currencyToKrw);
  } catch {
    return "";
  }
}

export function useSpendingForm({
  initialSpentDate = today(),
  initialAmount = "",
  initialMemo = "",
  initialCategory = "식비",
  fixedInputCurrency,
  bankNotificationId,
  onBankNotificationUnavailable,
  onQueued,
  onSaved,
  showSavedPopupOnSuccess = true,
}: UseSpendingFormOptions = {}) {
  const { isOnline, outboxSupported, queueTransaction } = usePwa();
  const {
    selectedCurrency: settingsCurrency,
    ratesToKrw,
    rateStatus,
    loadingSettings,
    refreshingRates,
    refreshRatesOnOpen,
    ratesForSaving,
  } = useAppSettings();
  // 화면 표시용("조회 중"). 저장은 막지 않고, 저장할 때 ratesForSaving()이 새 환율을 기다린다.
  const ratePending = loadingSettings || refreshingRates;
  // 이 폼에서 입력·저장하는 통화. 고정 통화가 없으면 설정 통화를 따른다.
  const selectedCurrency = fixedInputCurrency ?? settingsCurrency;
  const bankNotificationMode = Boolean(bankNotificationId);
  const submitLockedRef = useRef(false);
  const priorCurrencyRef = useRef(selectedCurrency);
  const [amountInput, setAmountInput] = useState(() => sanitizeCurrencyAmount(initialAmount, selectedCurrency));
  const [category, setCategory] = useState<SpendingCategory>(initialCategory);
  const [spentDate, setSpentDate] = useState(initialSpentDate);
  const [memo, setMemo] = useState(initialMemo);
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>({ type: "idle", message: "" });
  const [showSavedPopup, setShowSavedPopup] = useState(false);
  const quote = useMemo(() => ratesToKrw.VND ? { vndToKrw: ratesToKrw.VND, status: rateStatus } : null, [rateStatus, ratesToKrw.VND]);
  const inputToKrw = ratesToKrw[selectedCurrency];
  const activeCurrency = amountInput ? selectedCurrency : null;
  // 환율은 비동기로 도착한다. 입력 시점이 아니라 현재 환율에서 파생시켜, 늦게 도착한 환율도 KRW에 반영한다.
  const amountKrw = useMemo(
    () => (amountInput && inputToKrw ? convertToKrwOrEmpty(amountInput, selectedCurrency, inputToKrw) : ""),
    [amountInput, inputToKrw, selectedCurrency],
  );

  // 입력 시트를 열 때마다 최신 환율을 받는다(받는 동안 미리보기는 직전 환율, 저장은 새 환율).
  useEffect(() => {
    refreshRatesOnOpen();
  }, [refreshRatesOnOpen]);

  useEffect(() => {
    if (priorCurrencyRef.current !== selectedCurrency) {
      priorCurrencyRef.current = selectedCurrency;
      setAmountInput("");
      setErrors((previous) => ({ ...previous, amount: undefined }));
    }
  }, [selectedCurrency]);

  const canSubmit = !saving
    && Boolean(amountInput && spentDate)
    && (isOnline ? Boolean(quote && inputToKrw && amountKrw) : outboxSupported && !bankNotificationMode);
  const formattedInput = useMemo(() => formatCurrencyInput(amountInput, selectedCurrency), [amountInput, selectedCurrency]);
  const formattedKrw = useMemo(() => formatIntegerAmount(amountKrw), [amountKrw]);
  const displayRate = useMemo(() => formatCurrencyToKrwRate(inputToKrw), [inputToKrw]);

  function handleInputChange(value: string) {
    const nextAmount = sanitizeCurrencyAmount(value, selectedCurrency);
    setAmountInput(nextAmount);
    setSaveState({ type: "idle", message: "" });
    setErrors((prev) => ({ ...prev, amount: undefined }));
  }

  function handleCategoryChange(nextCategory: SpendingCategory) {
    setCategory(nextCategory);
    setErrors((prev) => ({ ...prev, category: undefined }));
  }

  function handleSpentDateChange(nextSpentDate: string) {
    setSpentDate(nextSpentDate);
    setErrors((prev) => ({ ...prev, spentDate: undefined }));
  }

  function validateForm() {
    const nextErrors: FormErrors = {};
    if (!amountInput) nextErrors.amount = "사용금액을 입력해 주세요.";
    if (!spentDate) nextErrors.spentDate = "소비일자를 선택해 주세요.";
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitLockedRef.current || saving) return;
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

    const clientTransactionId = typeof crypto?.randomUUID === "function" ? crypto.randomUUID() : undefined;
    const savedDate = spentDate;
    // 알림 등록은 오프라인 보관함으로 보내지 않는다(동기화 경로가 알림 연결을 모른다).
    const offlineDraft = clientTransactionId && !bankNotificationMode ? {
      clientTransactionId,
      spentDate,
      category,
      inputCurrency: selectedCurrency,
      inputAmount: amountInput,
      memo: memo.trim() || null,
    } : null;

    async function saveToOutbox() {
      if (!offlineDraft || !outboxSupported) throw new Error("이 브라우저에서는 오프라인 저장소를 사용할 수 없습니다.");
      await queueTransaction(offlineDraft);
      clearDraft();
      setSaveState({ type: "success", message: "기기에 보관했습니다. 연결 후 환율을 적용해 자동 저장합니다." });
      await onQueued?.(savedDate);
    }

    if (bankNotificationMode && (!isOnline || !navigator.onLine)) {
      submitLockedRef.current = false;
      setSaveState({ type: "error", message: "알림 등록은 인터넷에 연결된 상태에서 할 수 있습니다." });
      return;
    }

    if (!isOnline || !navigator.onLine) {
      setSaving(true);
      try {
        await saveToOutbox();
      } catch (error) {
        setSaveState({ type: "error", message: error instanceof Error ? error.message : "오프라인 저장에 실패했습니다." });
      } finally {
        setSaving(false);
        submitLockedRef.current = false;
      }
      return;
    }
    setSaving(true);
    let responseReceived = false;
    try {
      // 저장 직전 환율: 조회 중이면 그 결과, 마지막 조회가 60초를 넘었으면 새로 받은 환율 (D-023).
      const rates = await ratesForSaving();
      // 환율 응답을 받지 못했다. 아래 catch가 거래 저장 응답이 없을 때와 같이 오프라인 보관함으로 보낸다.
      if (!rates) throw new Error("최신 환율을 받지 못했습니다. 잠시 후 다시 저장해 주세요.");
      const saveInputToKrw = rates.ratesToKrw[selectedCurrency];
      const saveVndToKrw = rates.ratesToKrw.VND;
      const saveAmountKrw = saveInputToKrw ? convertToKrwOrEmpty(amountInput, selectedCurrency, saveInputToKrw) : "";
      if (!saveInputToKrw || !saveVndToKrw || !saveAmountKrw) {
        setSaveState({ type: "error", message: "환율 상태를 확인해 주세요." });
        return;
      }

      const draft: TransactionDraft = {
        ...(clientTransactionId ? { clientTransactionId } : {}),
        spentDate,
        category,
        amountVnd: calculateTransactionAmounts(amountInput, selectedCurrency, saveInputToKrw, saveVndToKrw).amountVnd,
        amountKrw: saveAmountKrw,
        inputCurrency: selectedCurrency,
        inputAmount: amountInput,
        inputToKrw: saveInputToKrw,
        vndToKrw: saveVndToKrw,
        exchangeRateStatus: rates.status,
        memo: memo.trim() || null,
        ...(bankNotificationId ? { bankNotificationId } : {}),
      };
      const response = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      responseReceived = true;
      if (!response.ok) {
        const payload = await response.json().catch(() => ({})) as { code?: string; error?: string };
        if (bankNotificationMode && payload.code === BANK_NOTIFICATION_NOT_PENDING) {
          setSaveState({ type: "idle", message: "" });
          await onBankNotificationUnavailable?.(payload.error ?? "이미 처리된 알림입니다.");
          return;
        }
        throw new Error(payload.error ?? "저장에 실패했습니다.");
      }
      const payload = await response.json() as { transaction?: { id?: string } };
      const createdId = payload.transaction?.id ?? clientTransactionId;

      if (createdId) {
        applyTransactionToCache({
          id: createdId,
          spentDate,
          category,
          amountVnd: draft.amountVnd,
          amountKrw: draft.amountKrw,
          inputCurrency: draft.inputCurrency,
          inputAmount: draft.inputAmount,
          inputToKrw: draft.inputToKrw,
          vndToKrw: draft.vndToKrw,
          memo: draft.memo ?? null,
        });
      } else {
        invalidateMonthlyTransactionsCache();
      }
      if (showSavedPopupOnSuccess) setShowSavedPopup(true);
      setSaveState({ type: "idle", message: "" });
      clearDraft();
      await onSaved?.(savedDate);
    } catch (error) {
      if (!responseReceived && offlineDraft && outboxSupported) {
        try {
          await saveToOutbox();
          return;
        } catch (queueError) {
          setSaveState({ type: "error", message: queueError instanceof Error ? queueError.message : "오프라인 저장에 실패했습니다." });
          return;
        }
      }
      setSaveState({ type: "error", message: error instanceof Error ? error.message : "저장에 실패했습니다." });
    } finally {
      setSaving(false);
      submitLockedRef.current = false;
    }
  }

  function clearDraft() {
    setAmountInput("");
    setMemo("");
    setErrors({});
  }

  return {
    activeCurrency,
    canSubmit,
    category,
    displayRate,
    errors,
    formattedKrw,
    formattedInput,
    handleCategoryChange,
    handleInputChange,
    handleSpentDateChange,
    handleSubmit,
    memo,
    offlineMode: !isOnline,
    ratePending,
    rateStatus,
    saveState,
    saving,
    selectedCurrency,
    setMemo,
    setShowSavedPopup,
    showSavedPopup,
    spentDate,
  };
}
