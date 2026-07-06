"use client";

import { Check, ChevronDown } from "lucide-react";

import { useSpendingForm } from "@/components/forms/use-spending-form";
import { ActionButton } from "@/components/ui/action-button";
import { StatusMessage } from "@/components/ui/status-message";
import type { ExchangeGainLossResult } from "@/lib/fx/exchange-gain-loss";
import { isDecimalCaretToken, preserveFormattedNumberCaret } from "@/lib/input/caret";
import { SPENDING_CATEGORIES, type SpendingCategory } from "@/types/transactions";

export function SpendingForm() {
  const {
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
    rateStatus,
    savedPopupButtonRef,
    saveState,
    saving,
    setMemo,
    setShowSavedPopup,
    showSavedPopup,
    spentDate,
  } = useSpendingForm();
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
            onChange={(event) => handleCategoryChange(event.target.value as SpendingCategory)}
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
          onChange={(event) => handleSpentDateChange(event.target.value)}
          className="h-12 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-3 text-base text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
        />
        {errors.spentDate && <p className="mt-1 text-xs font-medium text-red-600">{errors.spentDate}</p>}
      </label>

      <ActionButton
        type="submit"
        disabled={!canSubmit}
      >
        {saving ? "저장 중" : "저장"}
      </ActionButton>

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
                handleFxAmountVndChange(event.currentTarget.value);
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
                handleCurrentRateChange(event.currentTarget.value);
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
                handleExpectedRateChange(event.currentTarget.value);
              }}
              className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
              placeholder="5.64"
            />
          </label>
        </div>
      </section>

      {saveState.message && (
        <StatusMessage tone={saveState.type}>
          {saveState.message}
        </StatusMessage>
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
