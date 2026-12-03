"use client";

import { ChevronLeft, ChevronRight, Zap } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";

import { formatMeterDisplay } from "@/components/electric/electric-meter-format";
import { CurrencyToggle } from "@/components/ui/currency-toggle";
import { StatusMessage } from "@/components/ui/status-message";
import type { CurrencyCode } from "@/lib/fx/currency";
import type { ElectricSummary } from "@/types/electric";

type ElectricMonthSummaryProps = {
  monthNavDisabled: boolean;
  changeViewedMonth: (delta: number) => void;
  viewedMonth: string | null;
  lastMonth: string;
  currency: CurrencyCode;
  selectedCurrency: CurrencyCode;
  selectedCurrencyVersion: number;
  setCurrencySelection: Dispatch<SetStateAction<{ version: number; currency: CurrencyCode } | null>>;
  summary: ElectricSummary | undefined;
  displayedTotalAmount: string;
  displayedAverageAmount: string;
};

export function ElectricMonthSummary({
  monthNavDisabled,
  changeViewedMonth,
  viewedMonth,
  lastMonth,
  currency,
  selectedCurrency,
  selectedCurrencyVersion,
  setCurrencySelection,
  summary,
  displayedTotalAmount,
  displayedAverageAmount,
}: ElectricMonthSummaryProps) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1">
          <Zap aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--warning)]" />
          <button
            type="button"
            data-electric-month-nav="previous"
            aria-label="이전 달 요약"
            disabled={monthNavDisabled}
            onClick={() => changeViewedMonth(-1)}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-md text-[var(--text-secondary)] transition hover:bg-[var(--surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:text-[var(--text-muted)] disabled:opacity-40"
          >
            <ChevronLeft aria-hidden="true" className="h-4 w-4" />
          </button>
          <h2 className="whitespace-nowrap text-base font-semibold tabular-nums text-[var(--foreground)]">
            {viewedMonth ?? "이번 달"} 요약
          </h2>
          <button
            type="button"
            data-electric-month-nav="next"
            aria-label="다음 달 요약"
            disabled={monthNavDisabled || (viewedMonth ?? "") >= lastMonth}
            onClick={() => changeViewedMonth(1)}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-md text-[var(--text-secondary)] transition hover:bg-[var(--surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:text-[var(--text-muted)] disabled:opacity-40"
          >
            <ChevronRight aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
        <CurrencyToggle
          currency={currency}
          options={selectedCurrency === "KRW" ? ["KRW"] : [selectedCurrency, "KRW"]}
          activeClassName="bg-[var(--surface-elevated)] text-[var(--foreground)] shadow-sm"
          buttonClassName="h-11 min-w-12 rounded-md px-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          containerClassName="grid grid-flow-col auto-cols-fr rounded-md bg-[var(--surface-subtle)] p-1 text-xs font-semibold"
          inactiveClassName="text-[var(--text-muted)]"
          onChange={(nextCurrency) => setCurrencySelection({ version: selectedCurrencyVersion, currency: nextCurrency })}
        />
      </div>

      {summary?.guideMessage && (
        <StatusMessage tone="info" size="xs">
          {summary.guideMessage}
        </StatusMessage>
      )}

      <div className="grid grid-cols-[repeat(auto-fit,minmax(6.75rem,1fr))] gap-2">
        <Metric label="총 사용량" value={formatMeterDisplay(summary?.totalUsage) || "0"} suffix="kWh" />
        <Metric label="사용금액" value={displayedTotalAmount} />
        <Metric label="일평균" value={displayedAverageAmount} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-md bg-[var(--surface-subtle)] px-3 py-2 text-[11px] font-medium leading-4 tabular-nums text-[var(--text-secondary)]">
        <p className="min-w-0 break-words">
          기준 {summary?.baseDate ?? "-"} / {formatMeterDisplay(summary?.baseMeterValue) || "-"}
        </p>
        <p className="min-w-0 break-words sm:text-right">
          최근 {summary?.latestDate ?? "-"} / {formatMeterDisplay(summary?.latestMeterValue) || "-"}
        </p>
      </div>
    </section>
  );
}

function Metric({ label, value, suffix }: { label: string; value: string; suffix?: string }) {
  return (
    <div className="min-w-0 rounded-md bg-[var(--surface-subtle)] px-2.5 py-3 text-center">
      <p className="text-[11px] font-semibold text-[var(--text-muted)]">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold leading-snug tracking-[-0.01em] tabular-nums text-[var(--foreground)]">
        {value}
        {suffix ? <span className="ml-1 inline-block text-[11px] font-medium text-[var(--text-muted)]">{suffix}</span> : null}
      </p>
    </div>
  );
}
