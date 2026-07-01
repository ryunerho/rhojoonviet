"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import type { CurrencyCode } from "@/lib/fx/currency";
import type { ExchangeRateQuote, ExchangeRateStatus } from "@/lib/fx/exchange-rate";
import {
  convertKrwToVnd,
  convertVndToKrw,
  formatIntegerAmount,
  formatIntegerString,
  sanitizeIntegerInput,
} from "@/lib/fx/money";
import { apiExchangeRateProvider } from "@/lib/fx/api-provider";
import { isDecimalCaretToken, preserveFormattedNumberCaret } from "@/lib/input/caret";
import { SPENDING_CATEGORIES, type SpendingCategory, type TransactionDraft } from "@/types/transactions";

type FormErrors = Partial<Record<"amount" | "category" | "spentDate", string>>;

type SaveState =
  | { type: "idle"; message: "" }
  | { type: "success"; message: string }
  | { type: "error"; message: string };

type ExchangeGainLossResult = {
  type: "gain" | "loss" | "neutral";
  display: string;
};

const today = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");

  return `${year}-${month}-${day}`;
};

export function SpendingForm() {
  const savedPopupButtonRef = useRef<HTMLButtonElement>(null);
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
  const [spentDate, setSpentDate] = useState(today);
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

  useEffect(() => {
    if (showSavedPopup) {
      savedPopupButtonRef.current?.focus();
    }
  }, [showSavedPopup]);

  const inputAmount = activeCurrency === "KRW" ? amountKrw : amountVnd;
  const canSubmit = Boolean(quote) && !saving;

  const formattedVnd = useMemo(() => formatIntegerAmount(amountVnd), [amountVnd]);
  const formattedKrw = useMemo(() => formatIntegerAmount(amountKrw), [amountKrw]);
  const displayRate = useMemo(() => formatRatePerHundredVnd(quote?.vndToKrw), [quote]);
  const formattedFxAmountVnd = useMemo(() => formatIntegerAmount(fxAmountVnd), [fxAmountVnd]);
  const exchangeGainLoss = useMemo(
    () => calculateExchangeGainLoss(fxAmountVnd, currentRate, expectedRate),
    [currentRate, expectedRate, fxAmountVnd],
  );
  const exchangeSectionTitle = exchangeGainLoss.type === "gain"
    ? "환차익 계산"
    : exchangeGainLoss.type === "loss"
      ? "환차손 계산"
      : "환차익/손 계산";
  const exchangeResultLabel = exchangeGainLoss.type === "gain"
    ? "KRW 환차익"
    : exchangeGainLoss.type === "loss"
      ? "KRW 환차손"
      : "KRW 환차익/손";
  const exchangeResultInputClass = getExchangeResultInputClass(exchangeGainLoss.type);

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

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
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

    if (!activeCurrency || !quote) {
      submitLockedRef.current = false;
      setSaveState({ type: "error", message: "환율 상태를 확인해 주세요." });
      return;
    }

    const draft: TransactionDraft = {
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

    try {
      const response = await fetch("/api/transactions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(draft),
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? "저장에 실패했습니다.");
      }

      setShowSavedPopup(true);
      setSaveState({ type: "idle", message: "" });
      setActiveCurrency(null);
      setAmountVnd("");
      setAmountKrw("");
      setMemo("");
      setErrors({});
    } catch (error) {
      setSaveState({
        type: "error",
        message: error instanceof Error ? error.message : "저장에 실패했습니다.",
      });
    } finally {
      setSaving(false);
      submitLockedRef.current = false;
    }
  }

  return (
    <>
    <form className="w-full min-w-0 space-y-5" onSubmit={handleSubmit}>
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-slate-900">사용금액</legend>
        <div className="grid grid-cols-2 gap-3">
          <label className="block w-full min-w-0">
            <span className="mb-1 block text-xs font-medium text-slate-500">VND</span>
            <input
              inputMode="numeric"
              value={formattedVnd}
              disabled={activeCurrency === "KRW"}
              onChange={(event) => {
                preserveFormattedNumberCaret(event.currentTarget);
                handleVndChange(event.currentTarget.value);
              }}
              className="h-12 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-3 text-base font-semibold text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] disabled:bg-slate-100 disabled:text-slate-500"
              placeholder="0"
            />
          </label>
          <label className="block w-full min-w-0">
            <span className="mb-1 block text-xs font-medium text-slate-500">KRW</span>
            <input
              inputMode="numeric"
              value={formattedKrw}
              disabled={activeCurrency === "VND"}
              onChange={(event) => {
                preserveFormattedNumberCaret(event.currentTarget);
                handleKrwChange(event.currentTarget.value);
              }}
              className="h-12 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-3 text-base font-semibold text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] disabled:bg-slate-100 disabled:text-slate-500"
              placeholder="0"
            />
          </label>
        </div>
        {errors.amount && <p className="text-xs font-medium text-red-600">{errors.amount}</p>}
      </fieldset>

      <label className="block w-full min-w-0">
        <span className="mb-1 block text-sm font-semibold text-slate-900">카테고리</span>
        <div className="relative w-full min-w-0">
          <select
            value={category}
            onChange={(event) => {
              setCategory(event.target.value as SpendingCategory);
              setErrors((prev) => ({ ...prev, category: undefined }));
            }}
            className="h-12 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-3 pr-10 text-base text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
          >
            {SPENDING_CATEGORIES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
        </div>
        {errors.category && <p className="mt-1 text-xs font-medium text-red-600">{errors.category}</p>}
      </label>

      <label className="block w-full min-w-0">
        <span className="mb-1 block text-sm font-semibold text-slate-900">메모</span>
        <input
          type="text"
          value={memo}
          onChange={(event) => setMemo(event.target.value)}
          className="h-12 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-3 text-base text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
          placeholder="선택 입력"
        />
      </label>

      <label className="block w-full min-w-0">
        <span className="mb-1 block text-sm font-semibold text-slate-900">소비일자</span>
        <input
          type="date"
          value={spentDate}
          onChange={(event) => {
            setSpentDate(event.target.value);
            setErrors((prev) => ({ ...prev, spentDate: undefined }));
          }}
          className="h-12 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-3 text-base text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
        />
        {errors.spentDate && <p className="mt-1 text-xs font-medium text-red-600">{errors.spentDate}</p>}
      </label>

      <button
        type="submit"
        disabled={!canSubmit}
        className="h-12 w-full rounded-md bg-[var(--accent)] px-4 text-base font-semibold text-white transition hover:bg-[var(--accent-strong)] disabled:bg-slate-300 disabled:text-slate-500"
      >
        {saving ? "저장 중" : "저장"}
      </button>

      <div className="flex items-center justify-between gap-3 rounded-md bg-[var(--accent-soft)] px-3 py-2">
        <span className="text-sm font-semibold text-[var(--accent-strong)]">환율 상태</span>
        <div className="flex items-center gap-2">
          {displayRate && (
            <span className="text-xs font-semibold text-[var(--accent-strong)]">
              {displayRate}
            </span>
          )}
          <span className="rounded-md bg-white px-2 py-1 text-sm font-semibold text-[var(--accent-strong)]">
            {rateStatus}
          </span>
        </div>
      </div>

      <section className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3">
        <h2 className="text-sm font-semibold text-slate-900">{exchangeSectionTitle}</h2>

        <div className="grid grid-cols-2 gap-3">
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-medium text-slate-500">VND</span>
            <input
              inputMode="numeric"
              value={formattedFxAmountVnd}
              onChange={(event) => {
                preserveFormattedNumberCaret(event.currentTarget);
                setFxAmountVnd(sanitizeIntegerInput(event.currentTarget.value));
              }}
              className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
              placeholder="VND"
            />
          </label>

          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-medium text-slate-500">{exchangeResultLabel}</span>
            <input
              value={exchangeGainLoss.display}
              readOnly
              className={exchangeResultInputClass}
              aria-label="KRW 환차익 또는 환차손"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-medium text-slate-500">현재 환율</span>
            <input
              inputMode="decimal"
              value={currentRate}
              onFocus={(event) => moveCaretToEnd(event.currentTarget)}
              onClick={(event) => moveCaretToEnd(event.currentTarget)}
              onPointerUp={(event) => moveCaretToEnd(event.currentTarget)}
              onChange={(event) => {
                preserveFormattedNumberCaret(event.currentTarget, isDecimalCaretToken);
                setCurrentRate(sanitizeRatePerHundredInput(event.currentTarget.value));
              }}
              className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
              placeholder="0.00"
              aria-label="현재 환율"
            />
          </label>

          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-medium text-slate-500">예상 환율</span>
            <input
              inputMode="decimal"
              value={expectedRate}
              onFocus={(event) => moveCaretToEnd(event.currentTarget)}
              onClick={(event) => moveCaretToEnd(event.currentTarget)}
              onPointerUp={(event) => moveCaretToEnd(event.currentTarget)}
              onChange={(event) => {
                preserveFormattedNumberCaret(event.currentTarget, isDecimalCaretToken);
                setExpectedRate(sanitizeRatePerHundredInput(event.currentTarget.value));
              }}
              className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
              placeholder="5.64"
            />
          </label>
        </div>
      </section>

      {saveState.message && (
        <div
          className={[
            "rounded-md px-3 py-2 text-sm font-semibold",
            saveState.type === "success" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700",
          ].join(" ")}
          role="status"
        >
          {saveState.message}
        </div>
      )}
    </form>

    {showSavedPopup && (
      <div className="absolute inset-0 z-40 grid place-items-center bg-slate-950/35 px-8">
        <button
          ref={savedPopupButtonRef}
          type="button"
          onClick={() => setShowSavedPopup(false)}
          className="w-full rounded-3xl bg-white px-5 py-7 text-center shadow-2xl ring-1 ring-emerald-100"
        >
          <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-strong)]">
            <Check className="h-8 w-8" strokeWidth={3} />
          </span>
          <span className="block text-xl font-semibold text-slate-950">저장 완료</span>
          <span className="mt-2 block text-sm font-medium text-slate-500">
            소비 내역이 기록되었습니다.
          </span>
        </button>
      </div>
    )}
    </>
  );
}

function formatRatePerHundredVnd(vndToKrw: string | undefined) {
  if (!vndToKrw) {
    return "";
  }

  const rate = Number(vndToKrw);

  if (!Number.isFinite(rate) || rate <= 0) {
    return "";
  }

  return (rate * 100).toFixed(2);
}

function formatExpectedRatePerHundredVnd(currentRatePerHundredVnd: string) {
  const rate = Number(currentRatePerHundredVnd);

  if (!Number.isFinite(rate) || rate <= 0) {
    return "";
  }

  return Math.max(0, rate - 0.02).toFixed(2);
}

function sanitizeRatePerHundredInput(value: string) {
  const normalized = value.replace(/[^\d.]/g, "");

  if (!normalized) {
    return "";
  }

  const hasDecimalPoint = normalized.includes(".");
  const [integerPart = "", ...fractionParts] = normalized.split(".");
  const integer = integerPart.replace(/^0+(?=\d)/, "");
  const fraction = fractionParts.join("").slice(0, 2);

  if (hasDecimalPoint) {
    return `${integer || "0"}.${fraction}`;
  }

  return integer;
}

function calculateExchangeGainLoss(
  amountVnd: string,
  currentRatePerHundredVnd: string,
  expectedRatePerHundredVnd: string,
): ExchangeGainLossResult {
  const amount = Number(sanitizeIntegerInput(amountVnd));
  const currentRate = Number(currentRatePerHundredVnd);
  const expectedRate = Number(expectedRatePerHundredVnd);

  if (
    !Number.isFinite(amount)
    || amount <= 0
    || !Number.isFinite(currentRate)
    || currentRate <= 0
    || !Number.isFinite(expectedRate)
    || expectedRate <= 0
  ) {
    return { type: "neutral", display: "0 KRW" };
  }

  const result = Math.round((amount * (currentRate - expectedRate)) / 100);
  const display = `${formatIntegerString(Math.abs(result))} KRW`;

  if (result > 0) {
    return { type: "gain", display };
  }

  if (result < 0) {
    return { type: "loss", display };
  }

  return { type: "neutral", display: "0 KRW" };
}

function getExchangeResultInputClass(type: ExchangeGainLossResult["type"]) {
  const baseClass = "h-11 w-full min-w-0 appearance-none rounded-md border px-2 text-sm font-semibold outline-none";

  if (type === "gain") {
    return `${baseClass} border-emerald-200 bg-emerald-50 text-emerald-700`;
  }

  if (type === "loss") {
    return `${baseClass} border-red-200 bg-red-50 text-red-700`;
  }

  return `${baseClass} border-slate-200 bg-slate-100 text-slate-500`;
}

function moveCaretToEnd(input: HTMLInputElement) {
  requestAnimationFrame(() => {
    const position = input.value.length;

    try {
      input.setSelectionRange(position, position);
    } catch {
      // Some mobile browsers can reject selection updates for transient input states.
    }
  });
}
