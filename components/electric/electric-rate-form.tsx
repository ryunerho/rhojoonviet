"use client";

import type { Dispatch, SetStateAction } from "react";

import type { ElectricSaveState } from "@/components/electric/use-electric-mutations";
import { sanitizeCurrencyAmount, type CurrencyCode } from "@/lib/fx/currency";
import { formatCurrencyInput } from "@/lib/fx/money";

type ElectricRateFormProps = {
  isEditingRate: boolean;
  rateDraft: string;
  rateSaving: boolean;
  displayedRate: string;
  selectedCurrency: CurrencyCode;
  selectedCurrencyVersion: number;
  setRateDraft: Dispatch<SetStateAction<string>>;
  setEditingRate: Dispatch<SetStateAction<boolean>>;
  setEditingRateVersion: Dispatch<SetStateAction<number | null>>;
  setSaveState: Dispatch<SetStateAction<ElectricSaveState>>;
  saveElectricityRate: () => Promise<void>;
};

export function ElectricRateForm({
  isEditingRate,
  rateDraft,
  rateSaving,
  displayedRate,
  selectedCurrency,
  selectedCurrencyVersion,
  setRateDraft,
  setEditingRate,
  setEditingRateVersion,
  setSaveState,
  saveElectricityRate,
}: ElectricRateFormProps) {
  return (
    <section className="space-y-2 rounded-md border border-[var(--border)] bg-[var(--surface)] p-3">
      <h2 className="text-sm font-semibold text-[var(--foreground)]">전기 단가</h2>
      {/* 단가 수정 중 Enter를 누르면 저장 버튼과 같이 저장한다(Task 65). */}
      <form
        className="flex min-w-0 items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (rateSaving || !isEditingRate) return;
          void saveElectricityRate();
        }}
      >
        <input
          inputMode="decimal"
          enterKeyHint="done"
          aria-label="kWh당 전기 요금"
          disabled={!isEditingRate || rateSaving}
          value={isEditingRate ? rateDraft : formatCurrencyInput(displayedRate, selectedCurrency)}
          onKeyDown={(event) => {
            if (event.key === "Enter"
              && (event.nativeEvent.isComposing || event.keyCode === 229 || event.repeat)) {
              event.preventDefault();
            }
          }}
          onChange={(event) => setRateDraft(sanitizeCurrencyAmount(event.target.value, selectedCurrency))}
          className={`h-11 min-w-0 flex-1 appearance-none rounded-md border px-3 text-sm font-semibold tabular-nums outline-none transition focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${isEditingRate ? "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--foreground)] focus:border-[var(--accent)]" : "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)]"}`}
        />
        <span className="shrink-0 text-xs font-semibold text-[var(--text-muted)]">{selectedCurrency} / kWh</span>
        <button
          type="button"
          disabled={rateSaving || isEditingRate || !displayedRate}
          onClick={() => {
            setRateDraft(displayedRate);
            setEditingRate(true);
            setEditingRateVersion(selectedCurrencyVersion);
            setSaveState({ type: "idle", message: "" });
          }}
          className="h-11 shrink-0 rounded-md bg-[var(--surface-subtle)] px-3 text-xs font-semibold text-[var(--foreground)] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:text-[var(--text-muted)] disabled:opacity-60"
        >
          수정
        </button>
        <button
          type="submit"
          disabled={rateSaving || !isEditingRate}
          className="h-11 shrink-0 rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)] transition hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:bg-[var(--surface-subtle)] disabled:text-[var(--text-muted)]"
        >
          {rateSaving ? "저장 중" : "저장"}
        </button>
      </form>
    </section>
  );
}
