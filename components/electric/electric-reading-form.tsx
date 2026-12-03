"use client";

import { Save } from "lucide-react";
import type { Dispatch, FormEvent, SetStateAction } from "react";

import { formatMeterDisplay, sanitizeMeterInput } from "@/components/electric/electric-meter-format";
import type { ElectricPendingReplacement, ElectricSaveState } from "@/components/electric/use-electric-mutations";
import type { useElectricReadings } from "@/components/electric/use-electric-readings";
import { ActionButton } from "@/components/ui/action-button";
import { formatDateLabel } from "@/lib/calendar/date";
import { isDecimalCaretToken, preserveFormattedNumberCaret } from "@/lib/input/caret";

type ElectricReadingFormProps = {
  handleSave: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  saving: boolean;
  pendingReplacement: ElectricPendingReplacement | null;
  readingDate: string;
  setReadingDate: Dispatch<SetStateAction<string>>;
  meterValue: string;
  setMeterValue: Dispatch<SetStateAction<string>>;
  setSaveState: Dispatch<SetStateAction<ElectricSaveState>>;
  latestMeterHint: string;
  electricQuery: ReturnType<typeof useElectricReadings>;
  canSave: boolean;
  ratePending: boolean;
};

export function ElectricReadingForm({
  handleSave,
  saving,
  pendingReplacement,
  readingDate,
  setReadingDate,
  meterValue,
  setMeterValue,
  setSaveState,
  latestMeterHint,
  electricQuery,
  canSave,
  ratePending,
}: ElectricReadingFormProps) {
  return (
    <form className="space-y-4" onSubmit={handleSave}>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
        <label className="block w-full min-w-0">
          <span className="mb-1 block text-sm font-semibold text-[var(--foreground)]">일자</span>
          <input
            type="date"
            disabled={saving || Boolean(pendingReplacement)}
            value={readingDate}
            onChange={(event) => {
              setReadingDate(event.target.value);
              setSaveState({ type: "idle", message: "" });
            }}
            className="h-11 w-full min-w-0 appearance-none rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-sm tabular-nums text-[var(--foreground)] outline-none transition focus:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:bg-[var(--surface-subtle)] disabled:text-[var(--text-muted)]"
          />
        </label>

        <label className="block w-full min-w-0">
          <span className="mb-1 block text-sm font-semibold text-[var(--foreground)]">계량기</span>
          <input
            inputMode="decimal"
            disabled={saving || Boolean(pendingReplacement)}
            value={formatMeterDisplay(meterValue)}
            onChange={(event) => {
              preserveFormattedNumberCaret(event.currentTarget, isDecimalCaretToken);
              setMeterValue(sanitizeMeterInput(event.currentTarget.value));
              setSaveState({ type: "idle", message: "" });
            }}
            aria-describedby={latestMeterHint ? "electric-latest-meter-hint" : undefined}
            className="h-11 w-full min-w-0 appearance-none rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-sm font-semibold tabular-nums text-[var(--foreground)] outline-none transition placeholder:font-medium placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:bg-[var(--surface-subtle)] disabled:text-[var(--text-muted)]"
            // 비어 있으면 가장 최근 기록 수치를 흐리게 보여 준다(Task 80). 값으로 채우지는 않는다.
            placeholder={latestMeterHint || "0"}
          />
          {latestMeterHint && (
            <span id="electric-latest-meter-hint" className="sr-only">
              최근 기록 {formatDateLabel(electricQuery.latestReading?.readingDate ?? "")} {latestMeterHint}
            </span>
          )}
        </label>
      </div>

      <ActionButton
        type="submit"
        disabled={!canSave}
        className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
      >
        <Save aria-hidden="true" className="h-4 w-4" />
        {saving ? "저장 중" : ratePending ? "환율 확인 중" : "저장"}
      </ActionButton>
    </form>
  );
}
