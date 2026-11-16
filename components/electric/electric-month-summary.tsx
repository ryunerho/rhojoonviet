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
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1">
          <Zap className="h-4 w-4 shrink-0 text-[var(--warning)]" />
          <button
            type="button"
            data-electric-month-nav="previous"
            aria-label="이전 달 요약"
            disabled={monthNavDisabled}
            onClick={() => changeViewedMonth(-1)}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-md text-slate-600 disabled:text-slate-300"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <h2 className="whitespace-nowrap text-base font-semibold text-slate-950">
            {viewedMonth ?? "이번 달"} 요약
          </h2>
          <button
            type="button"
            data-electric-month-nav="next"
            aria-label="다음 달 요약"
            disabled={monthNavDisabled || (viewedMonth ?? "") >= lastMonth}
            onClick={() => changeViewedMonth(1)}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-md text-slate-600 disabled:text-slate-300"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <CurrencyToggle
          currency={currency}
          options={selectedCurrency === "KRW" ? ["KRW"] : [selectedCurrency, "KRW"]}
          activeClassName="bg-white text-slate-950 shadow-sm"
          buttonClassName="h-11 min-w-12 rounded-md px-2 transition"
          containerClassName="grid grid-cols-2 rounded-md bg-slate-100 p-1 text-xs font-semibold"
          inactiveClassName="text-slate-500"
          onChange={(nextCurrency) => setCurrencySelection({ version: selectedCurrencyVersion, currency: nextCurrency })}
        />
      </div>

      {summary?.guideMessage && (
        <StatusMessage tone="info" size="xs">
          {summary.guideMessage}
        </StatusMessage>
      )}

      <div className="grid grid-cols-[minmax(0,0.7fr)_minmax(0,1.45fr)_minmax(0,0.95fr)] gap-2">
        <Metric label="총 사용량" value={formatMeterDisplay(summary?.totalUsage) || "0"} suffix="kWh" />
        <Metric label="사용금액" value={displayedTotalAmount} />
        <Metric label="일평균" value={displayedAverageAmount} />
      </div>

      <div className="flex items-center gap-2 overflow-hidden rounded-md bg-slate-50 px-2 py-2 text-[10px] font-medium leading-4 text-slate-600">
        <p className="min-w-0 flex-1 truncate whitespace-nowrap">
          기준 {summary?.baseDate ?? "-"} / {formatMeterDisplay(summary?.baseMeterValue) || "-"}
        </p>
        <p className="min-w-0 flex-1 truncate whitespace-nowrap text-right">
          최근 {summary?.latestDate ?? "-"} / {formatMeterDisplay(summary?.latestMeterValue) || "-"}
        </p>
      </div>
    </section>
  );
}

function Metric({ label, value, suffix }: { label: string; value: string; suffix?: string }) {
  return (
    <div className="min-w-0 rounded-md bg-slate-50 px-1 py-3 text-center">
      <p className="text-[11px] font-semibold text-slate-500">{label}</p>
      <p className="mt-1 overflow-hidden whitespace-nowrap text-[13px] font-semibold tracking-[-0.01em] text-slate-950">
        {value}
        {suffix ? <span className="ml-1 text-[10px] text-slate-500">{suffix}</span> : null}
      </p>
    </div>
  );
}
