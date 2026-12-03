"use client";

import { Gauge } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";

import { formatMeterDisplay, sanitizeMeterInput } from "@/components/electric/electric-meter-format";
import type { ElectricPendingReplacement, ElectricSaveState, useElectricMutations } from "@/components/electric/use-electric-mutations";
import { ActionButton } from "@/components/ui/action-button";
import { formatDateLabel } from "@/lib/calendar/date";
import { isDecimalCaretToken, preserveFormattedNumberCaret } from "@/lib/input/caret";
import type { ElectricMeterReading, ElectricReadingsResponse } from "@/types/electric";

type ElectricReadingHistoryProps = {
  loading: boolean;
  data: ElectricReadingsResponse | null;
  readings: ElectricMeterReading[];
  displayedReadings: ElectricMeterReading[];
  selectedReadingId: string | null;
  setSelectedReadingId: Dispatch<SetStateAction<string | null>>;
  editingReadingId: string | null;
  setEditingReadingId: Dispatch<SetStateAction<string | null>>;
  editMeterValue: string;
  setEditMeterValue: Dispatch<SetStateAction<string>>;
  editReadingDate: string;
  setEditReadingDate: Dispatch<SetStateAction<string>>;
  setPendingDelete: Dispatch<SetStateAction<ElectricMeterReading | null>>;
  saving: boolean;
  mutatingId: string | null;
  pendingReplacement: ElectricPendingReplacement | null;
  setSaveState: Dispatch<SetStateAction<ElectricSaveState>>;
  formatKrwForDisplay: (amountKrw: string) => string;
  mutations: ReturnType<typeof useElectricMutations>;
};

export function ElectricReadingHistory({
  loading,
  data,
  readings,
  displayedReadings,
  selectedReadingId,
  setSelectedReadingId,
  editingReadingId,
  setEditingReadingId,
  editMeterValue,
  setEditMeterValue,
  editReadingDate,
  setEditReadingDate,
  setPendingDelete,
  saving,
  mutatingId,
  pendingReplacement,
  setSaveState,
  formatKrwForDisplay,
  mutations,
}: ElectricReadingHistoryProps) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Gauge aria-hidden="true" className="h-4 w-4 text-[var(--accent-strong)]" />
          <h2 className="text-base font-semibold text-[var(--foreground)]">전기 기록</h2>
        </div>
        {loading && <span className="text-xs text-[var(--text-muted)]">불러오는 중</span>}
      </div>

      {readings.length === 0 ? (
        <div className="rounded-md bg-[var(--surface-subtle)] p-3 text-sm">
          {/* 달을 넘긴 직후 응답 전에는 "기록 없음"으로 보이지 않게 한다. */}
          {loading && !data ? (
            <p className="text-[var(--text-secondary)]">불러오는 중입니다.</p>
          ) : (
            <div className="space-y-1">
              <p className="font-semibold text-[var(--foreground)]">아직 입력된 전기 기록이 없습니다.</p>
              <p className="text-xs leading-5 text-[var(--text-secondary)]">
                위 입력 칸에 첫 계량기 수치를 입력하고 저장하면 이번 달 사용량과 요금 계산이 시작됩니다.
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {displayedReadings.map((reading) => {
            const isSelected = selectedReadingId === reading.id;
            const isEditing = editingReadingId === reading.id;
            const isMutating = mutatingId === reading.id;

            return (
              <div
                key={reading.id}
                className={[
                  "rounded-md border bg-[var(--surface)] p-3 transition",
                  isSelected ? "border-[var(--accent)] ring-2 ring-[var(--accent-soft)]" : "border-[var(--border)]",
                ].join(" ")}
              >
                <button
                  type="button"
                  aria-expanded={isSelected}
                  disabled={saving || Boolean(mutatingId) || Boolean(pendingReplacement)}
                  onClick={() => {
                    setSelectedReadingId((current) => current === reading.id ? null : reading.id);
                    setEditingReadingId(null);
                    setEditMeterValue("");
                    setSaveState({ type: "idle", message: "" });
                  }}
                  className="w-full rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <p className="text-sm font-semibold tabular-nums text-[var(--foreground)]">{formatDateLabel(reading.readingDate)}</p>
                    <p className="text-sm font-semibold tabular-nums text-[var(--text-secondary)]">{formatMeterDisplay(reading.meterValue)}</p>
                  </div>
                  <div className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-2 text-xs">
                    <div className="rounded-md bg-[var(--surface-subtle)] px-2.5 py-2">
                      <p className="text-[var(--text-muted)]">일평균금액</p>
                      <p className="mt-1 break-words font-semibold tabular-nums text-[var(--foreground)]">
                        {formatKrwForDisplay(reading.dailyAmountKrw)}
                      </p>
                    </div>
                    <div className="rounded-md bg-[var(--surface-subtle)] px-2.5 py-2">
                      <p className="text-[var(--text-muted)]">누적금액</p>
                      <p className="mt-1 break-words font-semibold tabular-nums text-[var(--foreground)]">
                        {formatKrwForDisplay(reading.cumulativeAmountKrw)}
                      </p>
                    </div>
                  </div>
                </button>

                {isSelected && (
                  <div className="mt-3 space-y-2 border-t border-[var(--border)] pt-3">
                    {isEditing ? (
                      <form
                        className="space-y-2"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void mutations.updateReading(reading, { readingDate: editReadingDate, meterValue: editMeterValue });
                        }}
                      >
                        <label className="block w-full min-w-0">
                          <span className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">일자</span>
                          <input
                            type="date"
                            disabled={saving || Boolean(mutatingId)}
                            min={getMonthBounds(reading.readingDate).min}
                            max={getMonthBounds(reading.readingDate).max}
                            value={editReadingDate}
                            onChange={(event) => {
                              setEditReadingDate(event.target.value);
                              setSaveState({ type: "idle", message: "" });
                            }}
                            className="h-11 w-full min-w-0 appearance-none rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-sm font-semibold tabular-nums text-[var(--foreground)] outline-none transition focus:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:bg-[var(--surface-subtle)] disabled:text-[var(--text-muted)]"
                          />
                        </label>
                        <label className="block w-full min-w-0">
                          <span className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">계량기 수치</span>
                          <input
                            inputMode="decimal"
                            enterKeyHint="done"
                            disabled={saving || Boolean(mutatingId)}
                            value={formatMeterDisplay(editMeterValue)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter"
                                && (event.nativeEvent.isComposing || event.keyCode === 229 || event.repeat)) {
                                event.preventDefault();
                              }
                            }}
                            onChange={(event) => {
                              preserveFormattedNumberCaret(event.currentTarget, isDecimalCaretToken);
                              setEditMeterValue(sanitizeMeterInput(event.currentTarget.value));
                              setSaveState({ type: "idle", message: "" });
                            }}
                            className="h-11 w-full min-w-0 appearance-none rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-sm font-semibold tabular-nums text-[var(--foreground)] outline-none transition focus:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:bg-[var(--surface-subtle)] disabled:text-[var(--text-muted)]"
                          />
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <ActionButton
                            type="submit"
                            disabled={saving || Boolean(mutatingId) || !editMeterValue || !editReadingDate}
                            size="md"
                            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                          >
                            {isMutating ? "저장 중" : "수정 저장"}
                          </ActionButton>
                          <ActionButton
                            type="button"
                            disabled={saving || Boolean(mutatingId)}
                            onClick={() => {
                              setEditingReadingId(null);
                              setEditMeterValue("");
                            }}
                            size="md"
                            variant="muted"
                            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                          >
                            취소
                          </ActionButton>
                        </div>
                      </form>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <ActionButton
                          type="button"
                          disabled={saving || Boolean(mutatingId)}
                          onClick={() => {
                            setEditingReadingId(reading.id);
                            setEditMeterValue(reading.meterValue);
                            setEditReadingDate(reading.readingDate);
                          }}
                          size="md"
                          variant="muted"
                          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                        >
                          수정
                        </ActionButton>
                        <ActionButton
                          type="button"
                          disabled={saving || Boolean(mutatingId)}
                          onClick={() => setPendingDelete(reading)}
                          size="md"
                          variant="danger"
                          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                        >
                          {isMutating ? "삭제 중" : "삭제"}
                        </ActionButton>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

/** 기록이 속한 달의 첫날·마지막 날(YYYY-MM-DD). 날짜 입력의 min·max로 같은 달만 고르게 한다. */
function getMonthBounds(date: string) {
  const [year, month] = date.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const prefix = date.slice(0, 7);
  return { min: `${prefix}-01`, max: `${prefix}-${String(lastDay).padStart(2, "0")}` };
}
