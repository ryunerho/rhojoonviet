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
    <section className="space-y-2 rounded-md border border-[var(--border)] bg-white p-3">
      <p className="text-sm font-semibold text-slate-900">Electricity Price</p>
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
          className={`h-11 min-w-0 flex-1 rounded-md border px-3 text-sm font-semibold text-slate-950 outline-none ${isEditingRate ? "border-slate-300 bg-white focus:border-[var(--accent)]" : "border-slate-200 bg-slate-100 text-slate-500"}`}
        />
        <span className="shrink-0 text-xs font-semibold text-slate-500">{selectedCurrency} / kWh</span>
        <button
          type="button"
          disabled={rateSaving || isEditingRate || !displayedRate}
          onClick={() => {
            setRateDraft(displayedRate);
            setEditingRate(true);
            setEditingRateVersion(selectedCurrencyVersion);
            setSaveState({ type: "idle", message: "" });
          }}
          className="h-11 shrink-0 rounded-md bg-slate-100 px-3 text-xs font-semibold text-slate-700 disabled:opacity-50"
        >
          수정
        </button>
        <button
          type="submit"
          disabled={rateSaving || !isEditingRate}
          className="h-11 shrink-0 rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-white disabled:bg-slate-100 disabled:text-slate-400"
        >
          {rateSaving ? "저장 중" : "저장"}
        </button>
      </form>
    </section>
  );
}
