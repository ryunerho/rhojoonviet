"use client";

import { useEffect, useMemo, useState } from "react";

import type { CurrencyCode } from "@/lib/fx/currency";
import type { ExchangeRateQuote, ExchangeRateStatus } from "@/lib/fx/exchange-rate";
import {
  convertKrwToVnd,
  convertVndToKrw,
  formatIntegerAmount,
  sanitizeIntegerInput,
} from "@/lib/fx/money";
import { apiExchangeRateProvider } from "@/lib/fx/api-provider";
import { SPENDING_CATEGORIES, type SpendingCategory, type TransactionDraft } from "@/types/transactions";

type FormErrors = Partial<Record<"amount" | "category" | "spentDate", string>>;

type SaveState =
  | { type: "idle"; message: "" }
  | { type: "success"; message: string }
  | { type: "error"; message: string };

type SavedTransactionResult = Pick<
  TransactionDraft,
  "spentDate" | "category" | "amountVnd" | "amountKrw" | "inputCurrency" | "inputAmount" | "memo"
>;

const today = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");

  return `${year}-${month}-${day}`;
};

export function SpendingForm() {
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
  const [savedResult, setSavedResult] = useState<SavedTransactionResult | null>(null);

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
      })
      .catch(() => {
        if (!isMounted) {
          return;
        }

        setQuote(null);
        setRateStatus("이상");
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const inputAmount = activeCurrency === "KRW" ? amountKrw : amountVnd;
  const canSubmit = Boolean(quote) && !saving;

  const formattedVnd = useMemo(() => formatIntegerAmount(amountVnd), [amountVnd]);
  const formattedKrw = useMemo(() => formatIntegerAmount(amountKrw), [amountKrw]);
  const displayRate = useMemo(() => formatRatePerHundredVnd(quote?.vndToKrw), [quote]);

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
    setSaveState({ type: "idle", message: "" });

    if (!validateForm()) {
      setSaveState({ type: "error", message: "필수값을 확인해 주세요." });
      return;
    }

    if (!activeCurrency || !quote) {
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

      setSavedResult(draft);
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
    }
  }

  return (
    <>
    <form className="space-y-5" onSubmit={handleSubmit}>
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

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-slate-900">사용금액</legend>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">VND</span>
            <input
              inputMode="numeric"
              value={formattedVnd}
              disabled={activeCurrency === "KRW"}
              onChange={(event) => handleVndChange(event.target.value)}
              className="h-12 w-full rounded-md border border-slate-300 bg-white px-3 text-base font-semibold text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] disabled:bg-slate-100 disabled:text-slate-500"
              placeholder="0"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">KRW</span>
            <input
              inputMode="numeric"
              value={formattedKrw}
              disabled={activeCurrency === "VND"}
              onChange={(event) => handleKrwChange(event.target.value)}
              className="h-12 w-full rounded-md border border-slate-300 bg-white px-3 text-base font-semibold text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] disabled:bg-slate-100 disabled:text-slate-500"
              placeholder="0"
            />
          </label>
        </div>
        {errors.amount && <p className="text-xs font-medium text-red-600">{errors.amount}</p>}
      </fieldset>

      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-slate-900">카테고리</span>
        <select
          value={category}
          onChange={(event) => {
            setCategory(event.target.value as SpendingCategory);
            setErrors((prev) => ({ ...prev, category: undefined }));
          }}
          className="h-12 w-full rounded-md border border-slate-300 bg-white px-3 text-base text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
        >
          {SPENDING_CATEGORIES.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        {errors.category && <p className="mt-1 text-xs font-medium text-red-600">{errors.category}</p>}
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-slate-900">소비일자</span>
        <input
          type="date"
          value={spentDate}
          onChange={(event) => {
            setSpentDate(event.target.value);
            setErrors((prev) => ({ ...prev, spentDate: undefined }));
          }}
          className="h-12 w-full rounded-md border border-slate-300 bg-white px-3 text-base text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
        />
        {errors.spentDate && <p className="mt-1 text-xs font-medium text-red-600">{errors.spentDate}</p>}
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-slate-900">메모</span>
        <textarea
          value={memo}
          onChange={(event) => setMemo(event.target.value)}
          rows={3}
          className="w-full resize-none rounded-md border border-slate-300 bg-white px-3 py-3 text-base text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
          placeholder="선택 입력"
        />
      </label>

      <button
        type="submit"
        disabled={!canSubmit}
        className="h-12 w-full rounded-md bg-[var(--accent)] px-4 text-base font-semibold text-white transition hover:bg-[var(--accent-strong)] disabled:bg-slate-300 disabled:text-slate-500"
      >
        {saving ? "저장 중" : "저장"}
      </button>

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

    {savedResult && (
      <div className="absolute inset-0 z-40 flex items-end bg-slate-950/35">
        <div className="w-full rounded-t-2xl bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-[var(--accent-strong)]">저장 결과</p>
              <h2 className="text-xl font-semibold text-slate-950">소비 저장 완료</h2>
            </div>
            <button
              type="button"
              aria-label="닫기"
              onClick={() => setSavedResult(null)}
              className="grid h-9 w-9 place-items-center rounded-md bg-slate-100 text-slate-600"
            >
              ×
            </button>
          </div>

          <dl className="space-y-2 rounded-md bg-slate-50 p-3 text-sm">
            <ResultRow label="소비일자" value={savedResult.spentDate} />
            <ResultRow label="카테고리" value={savedResult.category} />
            <ResultRow label="입력 통화" value={savedResult.inputCurrency} />
            <ResultRow
              label="입력 금액"
              value={`${formatIntegerAmount(savedResult.inputAmount)} ${savedResult.inputCurrency}`}
            />
            <ResultRow label="VND 금액" value={`${formatIntegerAmount(savedResult.amountVnd)} VND`} />
            <ResultRow label="KRW 금액" value={`${formatIntegerAmount(savedResult.amountKrw)} KRW`} />
            {savedResult.memo && <ResultRow label="메모" value={savedResult.memo} />}
          </dl>
        </div>
      </div>
    )}
    </>
  );
}

function ResultRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className="min-w-0 text-right font-semibold text-slate-950">{value}</dd>
    </div>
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
