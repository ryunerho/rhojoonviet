"use client";

import { Gauge, Save, Zap } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import type { CurrencyCode } from "@/lib/fx/currency";
import type { ExchangeRateQuote, ExchangeRateStatus } from "@/lib/fx/exchange-rate";
import { formatIntegerString } from "@/lib/fx/money";
import { apiExchangeRateProvider } from "@/lib/fx/api-provider";
import type { ElectricMeterReading, ElectricReadingsResponse } from "@/types/electric";

type SaveState =
  | { type: "idle"; message: "" }
  | { type: "success" | "error" | "info"; message: string };

const today = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");

  return `${year}-${month}-${day}`;
};

export function ElectricPlaceholder() {
  const [readingDate, setReadingDate] = useState(today);
  const [meterValue, setMeterValue] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>("VND");
  const [quote, setQuote] = useState<ExchangeRateQuote | null>(null);
  const [rateStatus, setRateStatus] = useState<ExchangeRateStatus>("이상");
  const [data, setData] = useState<ElectricReadingsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mutatingId, setMutatingId] = useState<string | null>(null);
  const [selectedReadingId, setSelectedReadingId] = useState<string | null>(null);
  const [editingReadingId, setEditingReadingId] = useState<string | null>(null);
  const [editMeterValue, setEditMeterValue] = useState("");
  const [saveState, setSaveState] = useState<SaveState>({ type: "idle", message: "" });

  useEffect(() => {
    let ignore = false;

    apiExchangeRateProvider
      .getVndKrwRate()
      .then((nextQuote) => {
        if (!ignore) {
          setQuote(nextQuote);
          setRateStatus(nextQuote.status);
        }
      })
      .catch(() => {
        if (!ignore) {
          setQuote(null);
          setRateStatus("이상");
        }
      });

    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    let ignore = false;

    async function loadReadings() {
      setLoading(true);
      setSaveState({ type: "idle", message: "" });

      try {
        const response = await fetch("/api/electric-readings", {
          cache: "no-store",
        });

        if (!response.ok) {
          const payload = (await response.json()) as { error?: string };
          throw new Error(payload.error ?? "전기 데이터를 불러오지 못했습니다.");
        }

        const payload = (await response.json()) as ElectricReadingsResponse;
        if (!ignore) {
          setData(payload);
        }
      } catch (error) {
        if (!ignore) {
          setSaveState({
            type: "error",
            message: error instanceof Error ? error.message : "전기 데이터를 불러오지 못했습니다.",
          });
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadReadings();

    return () => {
      ignore = true;
    };
  }, []);

  const summary = data?.summary;
  const readings = data?.readings ?? [];
  const displayedTotalAmount = summary
    ? currency === "VND"
      ? summary.totalAmountVnd
      : summary.totalAmountKrw
    : "0";
  const displayedAverageAmount = summary
    ? currency === "VND"
      ? summary.averageDailyAmountVnd
      : summary.averageDailyAmountKrw
    : "0";
  const canSave = Boolean(readingDate && meterValue && quote && !saving);
  const rateLabel = useMemo(() => rateStatus, [rateStatus]);
  const displayRate = useMemo(() => formatRatePerHundredVnd(quote?.vndToKrw), [quote]);

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaveState({ type: "idle", message: "" });

    if (!quote) {
      setSaveState({ type: "error", message: "환율 상태를 확인해 주세요." });
      return;
    }

    if (!readingDate || !meterValue) {
      setSaveState({ type: "error", message: "일자와 계량기 수치를 입력해 주세요." });
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/electric-readings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          readingDate,
          meterValue,
          vndToKrw: quote.vndToKrw,
        }),
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? "저장에 실패했습니다.");
      }

      const payload = (await response.json()) as ElectricReadingsResponse;
      setData(payload);
      setMeterValue("");
      setSaveState({ type: "success", message: "저장 완료" });
    } catch (error) {
      setSaveState({
        type: "error",
        message: error instanceof Error ? error.message : "저장에 실패했습니다.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateReading(reading: ElectricMeterReading) {
    setSaveState({ type: "idle", message: "" });

    if (!editMeterValue) {
      setSaveState({ type: "error", message: "계량기 수치를 입력해 주세요." });
      return;
    }

    setMutatingId(reading.id);

    try {
      const response = await fetch(`/api/electric-readings/${reading.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          meterValue: editMeterValue,
        }),
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? "수정에 실패했습니다.");
      }

      const payload = (await response.json()) as ElectricReadingsResponse;
      setData(payload);
      setSelectedReadingId(null);
      setEditingReadingId(null);
      setEditMeterValue("");
      setSaveState({ type: "success", message: "수정 완료" });
    } catch (error) {
      setSaveState({
        type: "error",
        message: error instanceof Error ? error.message : "수정에 실패했습니다.",
      });
    } finally {
      setMutatingId(null);
    }
  }

  async function handleDeleteReading(reading: ElectricMeterReading) {
    const confirmed = window.confirm("정말 삭제하시겠습니까?");

    if (!confirmed) {
      return;
    }

    setSaveState({ type: "idle", message: "" });
    setMutatingId(reading.id);

    try {
      const response = await fetch(`/api/electric-readings/${reading.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? "삭제에 실패했습니다.");
      }

      const payload = (await response.json()) as ElectricReadingsResponse;
      setData(payload);
      setSelectedReadingId(null);
      setEditingReadingId(null);
      setEditMeterValue("");
      setSaveState({ type: "success", message: "삭제 완료" });
    } catch (error) {
      setSaveState({
        type: "error",
        message: error instanceof Error ? error.message : "삭제에 실패했습니다.",
      });
    } finally {
      setMutatingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <form className="space-y-4" onSubmit={handleSave}>
        <div className="flex items-center justify-between gap-3 rounded-md bg-[var(--accent-soft)] px-3 py-2">
          <span className="text-sm font-semibold text-[var(--accent-strong)]">환율 상태</span>
          <div className="flex items-center gap-2">
            {displayRate && (
              <span className="text-xs font-semibold text-[var(--accent-strong)]">
                {displayRate}
              </span>
            )}
            <span className="rounded-md bg-white px-2 py-1 text-sm font-semibold text-[var(--accent-strong)]">
              {rateLabel}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
          <label className="block w-full min-w-0">
            <span className="mb-1 block text-sm font-semibold text-slate-900">일자</span>
            <input
              type="date"
              value={readingDate}
              onChange={(event) => {
                setReadingDate(event.target.value);
                setSaveState({ type: "idle", message: "" });
              }}
              className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-1.5 text-[11px] text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
            />
          </label>

          <label className="block w-full min-w-0">
            <span className="mb-1 block text-sm font-semibold text-slate-900">계량기</span>
            <input
              inputMode="decimal"
              value={formatMeterDisplay(meterValue)}
              onChange={(event) => {
                setMeterValue(sanitizeMeterInput(event.target.value));
                setSaveState({ type: "idle", message: "" });
              }}
              className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-1.5 text-sm font-semibold text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
              placeholder="0"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={!canSave}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-md bg-[var(--accent)] px-4 text-base font-semibold text-white transition hover:bg-[var(--accent-strong)] disabled:bg-slate-300 disabled:text-slate-500"
        >
          <Save className="h-4 w-4" />
          {saving ? "저장 중" : "저장"}
        </button>
      </form>

      {saveState.message && (
        <div
          role="status"
          className={[
            "rounded-md px-3 py-2 text-sm font-semibold",
            saveState.type === "success" ? "bg-emerald-50 text-emerald-700" : "",
            saveState.type === "error" ? "bg-red-50 text-red-700" : "",
            saveState.type === "info" ? "bg-amber-50 text-amber-700" : "",
          ].join(" ")}
        >
          {saveState.message}
        </div>
      )}

      {data?.supabaseConfigured === false && (
        <div className="rounded-md bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">
          Supabase 환경변수가 없어 전기 데이터를 저장하거나 조회할 수 없습니다.
        </div>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-[var(--warning)]" />
            <h2 className="text-base font-semibold text-slate-950">
              {summary?.month ?? "이번 달"} 요약
            </h2>
          </div>
          <CurrencyToggle currency={currency} onChange={setCurrency} />
        </div>

        {summary?.guideMessage && (
          <p className="rounded-md bg-amber-50 px-3 py-2 text-xs font-semibold leading-5 text-amber-700">
            {summary.guideMessage}
          </p>
        )}

        <div className="grid grid-cols-3 gap-2">
          <Metric label="총 사용량" value={formatMeterDisplay(summary?.totalUsage) || "0"} suffix="kWh" />
          <Metric label="사용금액" value={formatAmount(displayedTotalAmount, currency)} />
          <Metric label="일평균" value={formatAmount(displayedAverageAmount, currency)} />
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

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Gauge className="h-4 w-4 text-[var(--accent-strong)]" />
            <h2 className="text-base font-semibold text-slate-950">History</h2>
          </div>
          {loading && <span className="text-xs text-slate-500">불러오는 중</span>}
        </div>

        {readings.length === 0 ? (
          <p className="rounded-md bg-slate-50 p-3 text-sm text-slate-500">
            입력된 계량기 기록이 없습니다.
          </p>
        ) : (
          <div className="space-y-2">
            {readings.map((reading) => {
              const isSelected = selectedReadingId === reading.id;
              const isEditing = editingReadingId === reading.id;
              const isMutating = mutatingId === reading.id;

              return (
                <div
                  key={reading.id}
                  className={[
                    "rounded-md border bg-white p-3 transition",
                    isSelected ? "border-[var(--accent)] ring-2 ring-[var(--accent-soft)]" : "border-slate-200",
                  ].join(" ")}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedReadingId((current) => current === reading.id ? null : reading.id);
                      setEditingReadingId(null);
                      setEditMeterValue("");
                      setSaveState({ type: "idle", message: "" });
                    }}
                    className="w-full text-left"
                  >
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <p className="text-sm font-semibold text-slate-950">{reading.readingDate}</p>
                      <p className="text-sm font-semibold text-slate-700">{formatMeterDisplay(reading.meterValue)}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-md bg-slate-50 px-2 py-2">
                        <p className="text-slate-500">당일금액</p>
                        <p className="mt-1 font-semibold text-slate-950">
                          {formatAmount(currency === "VND" ? reading.dailyAmountVnd : reading.dailyAmountKrw, currency)}
                        </p>
                      </div>
                      <div className="rounded-md bg-slate-50 px-2 py-2">
                        <p className="text-slate-500">누적금액</p>
                        <p className="mt-1 font-semibold text-slate-950">
                          {formatAmount(
                            currency === "VND" ? reading.cumulativeAmountVnd : reading.cumulativeAmountKrw,
                            currency,
                          )}
                        </p>
                      </div>
                    </div>
                  </button>

                  {isSelected && (
                    <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                      {isEditing ? (
                        <div className="space-y-2">
                          <label className="block w-full min-w-0">
                            <span className="mb-1 block text-xs font-semibold text-slate-600">계량기 수치</span>
                            <input
                              inputMode="decimal"
                              value={formatMeterDisplay(editMeterValue)}
                              onChange={(event) => {
                                setEditMeterValue(sanitizeMeterInput(event.target.value));
                                setSaveState({ type: "idle", message: "" });
                              }}
                              className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
                            />
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={isMutating || !editMeterValue}
                              onClick={() => handleUpdateReading(reading)}
                              className="h-11 rounded-md bg-[var(--accent)] text-sm font-semibold text-white disabled:bg-slate-300 disabled:text-slate-500"
                            >
                              {isMutating ? "저장 중" : "수정 저장"}
                            </button>
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() => {
                                setEditingReadingId(null);
                                setEditMeterValue("");
                              }}
                              className="h-11 rounded-md bg-slate-100 text-sm font-semibold text-slate-600 disabled:text-slate-400"
                            >
                              취소
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => {
                              setEditingReadingId(reading.id);
                              setEditMeterValue(reading.meterValue);
                            }}
                            className="h-11 rounded-md bg-slate-100 text-sm font-semibold text-slate-700 disabled:text-slate-400"
                          >
                            수정
                          </button>
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => handleDeleteReading(reading)}
                            className="h-11 rounded-md bg-red-50 text-sm font-semibold text-red-600 disabled:text-slate-400"
                          >
                            {isMutating ? "삭제 중" : "삭제"}
                          </button>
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
    </div>
  );
}

function CurrencyToggle({
  currency,
  onChange,
}: {
  currency: CurrencyCode;
  onChange: (currency: CurrencyCode) => void;
}) {
  return (
    <div className="grid grid-cols-2 rounded-md bg-slate-100 p-1 text-xs font-semibold">
      {(["VND", "KRW"] as const).map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          className={[
            "h-8 min-w-12 rounded-md px-2 transition",
            currency === option ? "bg-white text-slate-950 shadow-sm" : "text-slate-500",
          ].join(" ")}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

function Metric({ label, value, suffix }: { label: string; value: string; suffix?: string }) {
  return (
    <div className="min-w-0 rounded-md bg-slate-50 px-2 py-3 text-center">
      <p className="text-[11px] font-semibold text-slate-500">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold text-slate-950">
        {value}
        {suffix ? <span className="ml-1 text-[10px] text-slate-500">{suffix}</span> : null}
      </p>
    </div>
  );
}

function formatAmount(value: string, currency: CurrencyCode) {
  return currency === "VND" ? `${formatIntegerString(value)} VND` : `${formatIntegerString(value)} KRW`;
}

function sanitizeMeterInput(value: string) {
  const normalized = value.replace(/,/g, "").replace(/[^\d.]/g, "");
  const hasDecimalPoint = normalized.includes(".");
  const [integerPart = "", ...fractionParts] = normalized.split(".");
  const integer = integerPart.replace(/^0+(?=\d)/, "");
  const fraction = fractionParts.join("").slice(0, 2);

  if (hasDecimalPoint) {
    return `${integer || "0"}.${fraction}`;
  }

  return integer;
}

function formatMeterDisplay(value: string | null | undefined) {
  if (!value) {
    return "";
  }

  const normalized = value.trim().replace(/,/g, "");

  if (!normalized) {
    return "";
  }

  const hasDecimalPoint = normalized.includes(".");
  const [integerPart = "0", fractionPart = ""] = normalized.split(".");
  const formattedInteger = formatIntegerString(integerPart || "0");

  if (hasDecimalPoint) {
    return `${formattedInteger}.${fractionPart}`;
  }

  return formattedInteger;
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
