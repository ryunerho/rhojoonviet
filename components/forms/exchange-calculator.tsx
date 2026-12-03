"use client";

import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";

import { AccountBalanceCard } from "@/components/forms/account-balance-card";
import { CalculatorAmountInput } from "@/components/forms/calculator-amount-input";
import { useExchangeCalculator } from "@/components/forms/use-exchange-calculator";
import { CurrencySelectionSection } from "@/components/settings/currency-selection-section";
import { getCurrencyFractionDigits } from "@/lib/fx/currency";
import type { ExchangeGainLossResult } from "@/lib/fx/exchange-gain-loss";
import type { ExchangeRateStatus } from "@/lib/fx/exchange-rate";
import { isDecimalCaretToken, preserveFormattedNumberCaret } from "@/lib/input/caret";

export function ExchangeCalculator() {
  const [copyNotice, setCopyNotice] = useState<{ message: string } | null>(null);
  const [rateNotice, setRateNotice] = useState<{ ok: boolean } | null>(null);

  useEffect(() => {
    if (!copyNotice) return;
    const timeout = setTimeout(() => setCopyNotice(null), 2500);
    return () => clearTimeout(timeout);
  }, [copyNotice]);

  useEffect(() => {
    if (!rateNotice) return;
    const timeout = setTimeout(() => setRateNotice(null), 1000);
    return () => clearTimeout(timeout);
  }, [rateNotice]);

  async function copyAmount(value: string, currency: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopyNotice({ message: `${currency} ${value} 복사 완료` });
    } catch {
      setCopyNotice({ message: "복사하지 못했습니다. 다시 시도해 주세요." });
    }
  }

  const {
    activeCurrency,
    hasRefreshDraft,
    currentRate,
    displayUsdRate,
    displaySelectedRate,
    exchangeGainLoss,
    expectedRate,
    formattedAmountUsd,
    formattedAmountSelected,
    formattedFxAmount,
    formattedAmountKrw,
    handleCurrentRateChange,
    handleExpectedRateChange,
    handleFxAmountChange,
    handleUsdChange,
    handleKrwChange,
    handleSelectedChange,
    clearLinkedAmounts,
    loadingRates,
    refreshingRates,
    refreshRates,
    usdRateStatus,
    selectedRateStatus,
    selectedCurrency,
  } = useExchangeCalculator();

  async function refreshLatestRates() {
    if (refreshingRates) return;
    const ok = await refreshRates();
    setRateNotice({ ok });
  }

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

  return (
    <div className="w-full min-w-0 space-y-5" data-pull-refresh-draft={hasRefreshDraft}>
      <AccountBalanceCard />

      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold text-[var(--foreground)]">환율 계산</legend>

        <CurrencyPair
          foreignLabel={selectedCurrency}
          foreignValue={formattedAmountSelected}
          krwValue={formattedAmountKrw}
          foreignDisabled={activeCurrency !== null && activeCurrency !== selectedCurrency}
          krwDisabled={activeCurrency !== null && activeCurrency !== "KRW"}
          onForeignChange={handleSelectedChange}
          onKrwChange={handleKrwChange}
          onClear={clearLinkedAmounts}
          onCopy={copyAmount}
          foreignInputMode={getCurrencyFractionDigits(selectedCurrency) > 0 ? "decimal" : "numeric"}
        />

        {selectedCurrency !== "USD" &&
        <CurrencyPair
          foreignLabel="USD"
          foreignValue={formattedAmountUsd}
          krwValue={formattedAmountKrw}
          foreignDisabled={activeCurrency !== null && activeCurrency !== "USD"}
          krwDisabled={activeCurrency !== null && activeCurrency !== "KRW"}
          onForeignChange={handleUsdChange}
          onKrwChange={handleKrwChange}
          onClear={clearLinkedAmounts}
          onCopy={copyAmount}
          foreignInputMode="decimal"
        />}
      </fieldset>

      <div role="status" aria-atomic="true" className={copyNotice ? "text-sm text-[var(--accent-strong)]" : "sr-only"}>
        {copyNotice?.message ?? ""}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--border)] bg-[var(--accent-soft)] px-3 py-3">
        {/* "환율 상태"와 새로고침 버튼은 카드 세로 가운데에 한 줄로 두고, 확대·긴 환율 문자열에서는 자연스럽게 줄바꿈된다. */}
        <div className="relative flex min-w-0 items-center gap-2">
          <span className="whitespace-nowrap text-lg font-semibold text-[var(--accent-strong)]">환율 상태</span>
          <button
            type="button"
            onClick={() => void refreshLatestRates()}
            disabled={refreshingRates || loadingRates}
            aria-label="환율 새로고침"
            className="relative grid h-7 w-7 shrink-0 place-items-center rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--accent-strong)] shadow-sm transition before:absolute before:-inset-2 before:content-[''] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-60"
          >
            <RefreshCw
              aria-hidden="true"
              className={refreshingRates ? "h-4 w-4 animate-spin motion-reduce:animate-none" : "h-4 w-4"}
            />
          </button>
          <span role="status" aria-live="polite" className="absolute left-0 top-full mt-0.5 whitespace-nowrap text-xs font-semibold">
            {rateNotice &&
              <span className={rateNotice.ok ? "text-[var(--success-fg)]" : "text-[var(--danger-fg)]"}>
                {rateNotice.ok ? "갱신 완료" : "갱신 실패"}
              </span>}
          </span>
        </div>
        <div className="grid min-w-0 max-w-full flex-1 basis-[12rem] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1.5 text-sm font-semibold text-[var(--accent-strong)]">
          <RateStatusCells
            currency={selectedCurrency}
            rate={displaySelectedRate}
            status={selectedRateStatus}
            loading={loadingRates}
          />
          <RateStatusCells
            currency="USD"
            rate={displayUsdRate}
            status={usdRateStatus}
            loading={loadingRates}
          />
        </div>
      </div>

      <section className="space-y-3 rounded-md border border-[var(--border)] bg-[var(--surface)] p-3">
        <h2 className="text-sm font-semibold text-[var(--foreground)]">{exchangeSectionTitle}</h2>

        <div className="grid grid-cols-2 gap-3">
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">{selectedCurrency}</span>
            <input
              inputMode={getCurrencyFractionDigits(selectedCurrency) > 0 ? "decimal" : "numeric"}
              value={formattedFxAmount}
              onChange={(event) => {
                preserveFormattedNumberCaret(event.currentTarget, getCurrencyFractionDigits(selectedCurrency) > 0 ? isDecimalCaretToken : undefined);
                handleFxAmountChange(event.currentTarget.value);
              }}
              className={inputClassName}
              placeholder={selectedCurrency}
            />
          </label>

          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">{exchangeResultLabel}</span>
            <input
              value={exchangeGainLoss.display}
              readOnly
              className={getExchangeResultInputClass(exchangeGainLoss.type)}
              aria-label="KRW 환차익 또는 환차손"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">현재 환율</span>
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
              className={inputClassName}
              placeholder="0.00"
              aria-label="현재 환율"
            />
          </label>

          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">예상 환율</span>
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
              className={inputClassName}
              placeholder="5.64"
            />
          </label>
        </div>
      </section>

      <CurrencySelectionSection />
    </div>
  );
}

type CurrencyPairProps = {
  foreignLabel: string;
  foreignValue: string;
  krwValue: string;
  foreignDisabled: boolean;
  krwDisabled: boolean;
  onForeignChange: (value: string) => void;
  onKrwChange: (value: string) => void;
  onClear: () => void;
  onCopy: (value: string, currency: string) => void;
  foreignInputMode?: "numeric" | "decimal";
};

function CurrencyPair({
  foreignLabel,
  foreignValue,
  krwValue,
  foreignDisabled,
  krwDisabled,
  onForeignChange,
  onKrwChange,
  onClear,
  onCopy,
  foreignInputMode = "numeric",
}: CurrencyPairProps) {
  return (
    <section className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-3">
      <div className="grid grid-cols-2 gap-3">
        <label className="block w-full min-w-0">
          <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">{foreignLabel}</span>
          <CalculatorAmountInput
            inputMode={foreignInputMode}
            value={foreignValue}
            readOnly={foreignDisabled}
            onChange={onForeignChange}
            onClear={onClear}
            onCopy={(value) => onCopy(value, foreignLabel)}
            label={`${foreignLabel} 금액`}
          />
        </label>
        <label className="block w-full min-w-0">
          <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">KRW</span>
          <CalculatorAmountInput
            value={krwValue}
            readOnly={krwDisabled}
            onChange={onKrwChange}
            onClear={onClear}
            onCopy={(value) => onCopy(value, "KRW")}
            label={`${foreignLabel} 환산 KRW 금액`}
          />
        </label>
      </div>
    </section>
  );
}

type RateStatusCellsProps = {
  currency: string;
  rate: string;
  status: ExchangeRateStatus;
  loading: boolean;
};

function RateStatusCells({ currency, rate, status, loading }: RateStatusCellsProps) {
  const badgeClass = loading
    ? "border border-[var(--border)] bg-[var(--neutral-bg)] text-[var(--neutral-fg)]"
    : status === "이상"
      ? "border border-[var(--border)] bg-[var(--danger-bg)] text-[var(--danger-fg)]"
      : "border border-[var(--border)] bg-[var(--surface)] text-[var(--accent-strong)]";

  return (
    <>
      <span className="shrink-0 justify-self-start">{currency}</span>
      <span className="min-w-0 justify-self-end break-words text-right tabular-nums">
        {loading ? "조회 중" : rate || "-"}
      </span>
      <span className={`shrink-0 whitespace-nowrap rounded-md px-2 py-1 text-center ${badgeClass}`}>
        {loading ? "대기" : status}
      </span>
    </>
  );
}

const inputClassName =
  "h-11 w-full min-w-0 appearance-none rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-sm font-semibold tabular-nums text-[var(--foreground)] placeholder:text-[var(--text-muted)] outline-none transition focus:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]";

function getExchangeResultInputClass(type: ExchangeGainLossResult["type"]) {
  const baseClass =
    "h-11 w-full min-w-0 appearance-none rounded-md border px-2 text-sm font-semibold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]";

  if (type === "gain") {
    return `${baseClass} border-[var(--border)] bg-[var(--success-bg)] text-[var(--success-fg)]`;
  }

  if (type === "loss") {
    return `${baseClass} border-[var(--border)] bg-[var(--danger-bg)] text-[var(--danger-fg)]`;
  }

  return `${baseClass} border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]`;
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
