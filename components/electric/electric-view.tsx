"use client";

import { ChevronLeft, ChevronRight, Gauge, Save, Trash2, Zap } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { ElectricReplacementDialog } from "@/components/electric/electric-replacement-dialog";
import { useElectricReadings } from "@/components/electric/use-electric-readings";
import { useAppSettings } from "@/components/settings/app-settings-provider";
import { TransactionSaveCompletePopup } from "@/components/transactions/transaction-save-complete-popup";
import { ActionButton } from "@/components/ui/action-button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { NoticeDialog } from "@/components/ui/notice-dialog";
import { CurrencyToggle } from "@/components/ui/currency-toggle";
import { StatusMessage, type StatusMessageTone } from "@/components/ui/status-message";
import { addMonths, formatDateLabel } from "@/lib/calendar/date";
import { DEFAULT_ELECTRICITY_RATE_SETTINGS } from "@/lib/electric/constants";
import { formatCurrencyAmount, sanitizeCurrencyAmount, type CurrencyCode } from "@/lib/fx/currency";
import { convertCurrencyToKrw, convertKrwToCurrency, formatCurrencyInput, formatIntegerString } from "@/lib/fx/money";
import { isDecimalCaretToken, preserveFormattedNumberCaret } from "@/lib/input/caret";
import type { ElectricMeterReading, ElectricReadingConflict, ElectricReadingsResponse } from "@/types/electric";

type SaveState =
  | { type: "idle"; message: "" }
  | { type: StatusMessageTone; message: string };

type ReadingDraft = { readingDate: string; meterValue: string };
type PendingReplacement = {
  draft: ReadingDraft;
  existingReading: ElectricReadingConflict["existingReading"];
};

// 앱이 이보다 오래 가려져 있다가 다시 보이면 전기 기록을 다시 불러온다(달력과 같은 기준).
const RESUME_RELOAD_AFTER_MS = 60_000;

const today = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");

  return `${year}-${month}-${day}`;
};

export function ElectricView() {
  const {
    loadingSettings,
    ratesToKrw,
    refreshingRates,
    refreshRatesOnOpen,
    ratesForSaving,
    selectedCurrency,
    selectedCurrencyVersion,
  } = useAppSettings();
  // 설치형 앱은 자정을 넘겨 백그라운드에 남을 수 있어 "오늘"을 상태로 두고 다시 보일 때 갱신한다.
  const [todayValue, setTodayValue] = useState(today);
  const [readingDate, setReadingDate] = useState(todayValue);
  const [meterValue, setMeterValue] = useState("");
  const [currencySelection, setCurrencySelection] = useState<{ version: number; currency: CurrencyCode } | null>(null);
  const currency = currencySelection?.version === selectedCurrencyVersion
    ? currencySelection.currency
    : selectedCurrency;
  const [editingRate, setEditingRate] = useState(false);
  const [editingRateVersion, setEditingRateVersion] = useState<number | null>(null);
  const [rateDraft, setRateDraft] = useState("");
  const [rateSaving, setRateSaving] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mutatingId, setMutatingId] = useState<string | null>(null);
  const [selectedReadingId, setSelectedReadingId] = useState<string | null>(null);
  const [editingReadingId, setEditingReadingId] = useState<string | null>(null);
  const [editMeterValue, setEditMeterValue] = useState("");
  const [editReadingDate, setEditReadingDate] = useState("");
  const [saveState, setSaveState] = useState<SaveState>({ type: "idle", message: "" });
  const [saveCompleteAction, setSaveCompleteAction] = useState<"saved" | "updated" | "deleted" | null>(null);
  const [pendingReplacement, setPendingReplacement] = useState<PendingReplacement | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ElectricMeterReading | null>(null);
  // 수정 폼은 목록 아래쪽에 있어 위쪽 상태 문구가 보이지 않는다. 날짜 중복은 팝업으로 알린다.
  // 수정 저장 오류는 수정 폼이 목록 아래에 있어 위쪽 상태 문구가 보이지 않으므로 팝업으로 띄운다.
  const [editNotice, setEditNotice] = useState<{ title: string; description: string } | null>(null);
  const mutationPendingRef = useRef(false);
  const electricQuery = useElectricReadings();
  const { data, loading } = electricQuery;
  // 요약 달 이동 (Task 80). 다음 달은 이번 달(최근 기록이 더 뒤면 그 달)까지.
  const viewedMonth = electricQuery.month;
  const lastMonth = [todayValue.slice(0, 7), electricQuery.latestMonth ?? ""].sort().at(-1) ?? todayValue.slice(0, 7);
  const monthNavDisabled = !viewedMonth || saving || rateSaving || Boolean(mutatingId) || Boolean(pendingReplacement);
  const latestMeterHint = electricQuery.latestReading ? formatMeterDisplay(electricQuery.latestReading.meterValue) : "";

  // 전기 기록은 저장할 때의 VND 환율을 함께 저장한다. 탭을 열 때마다 최신 환율을 받고,
  // 저장 직전에는 ratesForSaving()으로 조회 중이면 그 결과, 60초 넘었으면 새로 받은 환율을 쓴다 (D-023).
  // (Activity가 숨겨지면 effect가 정리되고, 다시 보이면 다시 실행된다. 앱 복귀는 provider가 처리한다.)
  useEffect(() => {
    refreshRatesOnOpen();
  }, [refreshRatesOnOpen]);
  // 화면 표시용("환율 확인 중"). 저장 버튼은 막지 않는다.
  const ratePending = loadingSettings || refreshingRates;
  const hasVndRate = Boolean(ratesToKrw.VND);

  const { reload: reloadReadings } = electricQuery;
  useEffect(() => {
    let hiddenAt = document.visibilityState === "hidden" ? Date.now() : 0;
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }

      const hiddenFor = hiddenAt ? Date.now() - hiddenAt : 0;
      hiddenAt = 0;
      const nextToday = today();

      if (nextToday !== todayValue) {
        setTodayValue(nextToday);
        // 기본값(이전 오늘)을 그대로 두고 있었으면 새 오늘로 옮긴다. 사용자가 고른 날짜는 그대로 둔다.
        setReadingDate((current) => current === todayValue ? nextToday : current);
      }

      // 달이 바뀌었거나 오래 가려져 있었으면 이번 달 요약을 다시 받는다.
      if (nextToday.slice(0, 7) !== todayValue.slice(0, 7) || hiddenFor >= RESUME_RELOAD_AFTER_MS) {
        void reloadReadings();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [reloadReadings, todayValue]);

  const summary = data?.summary;
  const readings = data?.readings ?? [];
  const displayedReadings = [...readings].sort((a, b) => b.readingDate.localeCompare(a.readingDate));
  // 환율이 오기 전에는 KRW 금액을 다른 통화 이름으로 보여주지 않도록 "—"를 표시한다.
  const displayRateToKrw = currency === "KRW" ? "1" : ratesToKrw[currency];
  const formatKrwForDisplay = (amountKrw: string) => {
    const converted = displayRateToKrw ? convertKrwToCurrency(amountKrw, currency, displayRateToKrw) : "";
    return converted ? formatAmount(converted, currency) : "—";
  };
  const displayedTotalAmount = summary ? formatKrwForDisplay(summary.totalAmountKrw) : formatAmount("0", currency);
  const displayedAverageAmount = summary ? formatKrwForDisplay(summary.averageDailyAmountKrw) : formatAmount("0", currency);
  const storedRateCurrency = summary?.electricityRateCurrency ?? "VND";
  const storedRateToKrw = summary?.electricityRateToKrw ?? ratesToKrw[storedRateCurrency];
  const storedRateAmount = summary?.electricityRateAmount ?? DEFAULT_ELECTRICITY_RATE_SETTINGS.electricityRateAmount;
  const storedRateKrw = storedRateToKrw
    ? convertCurrencyToKrw(storedRateAmount, storedRateCurrency, storedRateToKrw)
    : "";
  const displayedRate = storedRateCurrency === selectedCurrency
    ? storedRateAmount
    : storedRateKrw && ratesToKrw[selectedCurrency]
      ? convertKrwToCurrency(storedRateKrw, selectedCurrency, ratesToKrw[selectedCurrency])
      : "";
  const isEditingRate = editingRate && editingRateVersion === selectedCurrencyVersion;
  const canSave = Boolean(readingDate && meterValue && hasVndRate && !saving && !mutatingId && !pendingReplacement);

  function changeViewedMonth(delta: number) {
    if (!viewedMonth) return;
    const nextMonth = addMonths(viewedMonth, delta);
    if (delta > 0 && nextMonth > lastMonth) return;
    // 다른 달 기록을 고른 채로 넘어가지 않게 선택·수정을 닫는다.
    setSelectedReadingId(null);
    setEditingReadingId(null);
    setEditMeterValue("");
    setSaveState({ type: "idle", message: "" });
    electricQuery.setMonth(nextMonth);
  }

  async function saveElectricityRate() {
    if (!isEditingRate) return;
    const amount = sanitizeCurrencyAmount(rateDraft, selectedCurrency);
    if (!amount || Number(amount) <= 0 || !ratesToKrw[selectedCurrency]) {
      setSaveState({ type: "error", message: "전기 단가를 확인해 주세요." });
      return;
    }
    setRateSaving(true);
    setSaveState({ type: "idle", message: "" });
    try {
      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          electricityRateAmount: amount,
          electricityRateCurrency: selectedCurrency,
        }),
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "전기 단가를 저장하지 못했습니다.");
      setEditingRate(false);
      setEditingRateVersion(null);
      setSaveState({ type: "success", message: "전기 단가를 저장했습니다." });
      await electricQuery.reload();
    } catch (error) {
      setSaveState({ type: "error", message: error instanceof Error ? error.message : "전기 단가를 저장하지 못했습니다." });
    } finally {
      setRateSaving(false);
    }
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (mutationPendingRef.current || pendingReplacement) {
      return;
    }

    setSaveState({ type: "idle", message: "" });

    if (!hasVndRate) {
      setSaveState({ type: "error", message: "환율 상태를 확인해 주세요." });
      return;
    }

    if (!readingDate || !meterValue) {
      setSaveState({ type: "error", message: "일자와 계량기 수치를 입력해 주세요." });
      return;
    }

    await saveReading({ readingDate, meterValue });
  }

  async function saveReading(draft: ReadingDraft, existingReading?: PendingReplacement["existingReading"]) {
    if (mutationPendingRef.current) {
      return;
    }

    mutationPendingRef.current = true;
    setSaving(true);
    setSaveState({ type: "idle", message: "" });

    try {
      // 저장 직전 환율(교체 확인 후 저장도 같다). 받지 못하면 저장하지 않는다.
      const rates = await ratesForSaving();
      const vndToKrw = rates?.ratesToKrw.VND;
      if (!vndToKrw) {
        throw new Error("최신 환율을 받지 못했습니다. 잠시 후 다시 저장해 주세요.");
      }

      const response = await fetch("/api/electric-readings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...draft,
          vndToKrw,
          ...(existingReading && {
            replaceExisting: { id: existingReading.id, meterValue: existingReading.meterValue },
          }),
        }),
      });

      const payload = await response.json();

      if (response.status === 409 && payload.code === "ELECTRIC_READING_EXISTS") {
        const conflict = payload as ElectricReadingConflict;
        setPendingReplacement({ draft, existingReading: conflict.existingReading });

        if (existingReading) {
          setSaveState({ type: "error", message: "기존 기록이 변경되었습니다. 최신 수치를 다시 확인해 주세요." });
        }

        return;
      }

      if (!response.ok) {
        throw new Error(payload.error ?? "저장에 실패했습니다.");
      }

      electricQuery.update(payload as ElectricReadingsResponse);
      setMeterValue("");
      setPendingReplacement(null);
      setSelectedReadingId(null);
      setEditingReadingId(null);
      setEditMeterValue("");
      setSaveCompleteAction(existingReading ? "updated" : "saved");
    } catch (error) {
      setSaveState({
        type: "error",
        message: error instanceof Error ? error.message : "저장에 실패했습니다.",
      });
    } finally {
      mutationPendingRef.current = false;
      setSaving(false);
    }
  }

  async function handleUpdateReading(reading: ElectricMeterReading) {
    if (mutationPendingRef.current || pendingReplacement) {
      return;
    }

    setSaveState({ type: "idle", message: "" });

    if (!editReadingDate) {
      setEditNotice({ title: "수정할 수 없습니다", description: "일자를 입력해 주세요." });
      return;
    }

    if (!editMeterValue) {
      setEditNotice({ title: "수정할 수 없습니다", description: "계량기 수치를 입력해 주세요." });
      return;
    }

    mutationPendingRef.current = true;
    setMutatingId(reading.id);

    try {
      const response = await fetch(`/api/electric-readings/${reading.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          meterValue: editMeterValue,
          readingDate: editReadingDate,
        }),
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string; code?: string };
        if (response.status === 409 && payload.code === "ELECTRIC_READING_DATE_EXISTS") {
          setEditNotice({
            title: "이미 기록이 존재합니다",
            description: "선택한 날짜에 이미 계량기 기록이 있습니다. 날짜를 확인해 주세요.",
          });
          return;
        }
        throw new Error(payload.error ?? "수정에 실패했습니다.");
      }

      const payload = (await response.json()) as ElectricReadingsResponse;
      electricQuery.update(payload);
      setSelectedReadingId(null);
      setEditingReadingId(null);
      setEditMeterValue("");
      setSaveCompleteAction("updated");
    } catch (error) {
      setEditNotice({
        title: "수정할 수 없습니다",
        description: error instanceof Error ? error.message : "수정에 실패했습니다.",
      });
    } finally {
      mutationPendingRef.current = false;
      setMutatingId(null);
    }
  }

  async function handleDeleteReading(reading: ElectricMeterReading) {
    if (mutationPendingRef.current || pendingReplacement) {
      return;
    }

    setSaveState({ type: "idle", message: "" });
    mutationPendingRef.current = true;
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
      electricQuery.update(payload);
      setSelectedReadingId(null);
      setEditingReadingId(null);
      setEditMeterValue("");
      setSaveCompleteAction("deleted");
    } catch (error) {
      setSaveState({
        type: "error",
        message: error instanceof Error ? error.message : "삭제에 실패했습니다.",
      });
    } finally {
      mutationPendingRef.current = false;
      setMutatingId(null);
    }
  }

  return (
    <div className="space-y-5" data-pull-refresh-draft={Boolean(meterValue || editingReadingId || pendingReplacement || pendingDelete || editNotice || isEditingRate || readingDate !== todayValue)} data-pull-refresh-busy={saving || rateSaving || Boolean(mutatingId)}>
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

      <form className="space-y-4" onSubmit={handleSave}>
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
          <label className="block w-full min-w-0">
            <span className="mb-1 block text-sm font-semibold text-slate-900">일자</span>
            <input
              type="date"
              disabled={saving || Boolean(pendingReplacement)}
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
              disabled={saving || Boolean(pendingReplacement)}
              value={formatMeterDisplay(meterValue)}
              onChange={(event) => {
                preserveFormattedNumberCaret(event.currentTarget, isDecimalCaretToken);
                setMeterValue(sanitizeMeterInput(event.currentTarget.value));
                setSaveState({ type: "idle", message: "" });
              }}
              aria-describedby={latestMeterHint ? "electric-latest-meter-hint" : undefined}
              className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-1.5 text-sm font-semibold text-slate-950 outline-none transition placeholder:font-medium placeholder:text-slate-400 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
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
        >
          <Save className="h-4 w-4" />
          {saving ? "저장 중" : ratePending ? "환율 확인 중" : "저장"}
        </ActionButton>
      </form>

      {!pendingReplacement && (electricQuery.error || saveState.message) && (
        <StatusMessage tone={electricQuery.error ? "error" : saveState.type}>
          {electricQuery.error || saveState.message}
        </StatusMessage>
      )}

      {data?.supabaseConfigured === false && (
        <StatusMessage tone="info" size="xs">
          Supabase 환경변수가 없어 전기 데이터를 저장하거나 조회할 수 없습니다.
        </StatusMessage>
      )}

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

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Gauge className="h-4 w-4 text-[var(--accent-strong)]" />
            <h2 className="text-base font-semibold text-slate-950">기록</h2>
          </div>
          {loading && <span className="text-xs text-slate-500">불러오는 중</span>}
        </div>

        {readings.length === 0 ? (
          <p className="rounded-md bg-slate-50 p-3 text-sm text-slate-500">
            {/* 달을 넘긴 직후 응답 전에는 "기록 없음"으로 보이지 않게 한다. */}
            {loading && !data ? "불러오는 중입니다." : "입력된 계량기 기록이 없습니다."}
          </p>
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
                    "rounded-md border bg-white p-3 transition",
                    isSelected ? "border-[var(--accent)] ring-2 ring-[var(--accent-soft)]" : "border-slate-200",
                  ].join(" ")}
                >
                  <button
                    type="button"
                    disabled={saving || Boolean(mutatingId) || Boolean(pendingReplacement)}
                    onClick={() => {
                      setSelectedReadingId((current) => current === reading.id ? null : reading.id);
                      setEditingReadingId(null);
                      setEditMeterValue("");
                      setSaveState({ type: "idle", message: "" });
                    }}
                    className="w-full text-left"
                  >
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <p className="text-sm font-semibold text-slate-950">{formatDateLabel(reading.readingDate)}</p>
                      <p className="text-sm font-semibold text-slate-700">{formatMeterDisplay(reading.meterValue)}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-md bg-slate-50 px-2 py-2">
                        <p className="text-slate-500">일평균금액</p>
                        <p className="mt-1 font-semibold text-slate-950">
                          {formatKrwForDisplay(reading.dailyAmountKrw)}
                        </p>
                      </div>
                      <div className="rounded-md bg-slate-50 px-2 py-2">
                        <p className="text-slate-500">누적금액</p>
                        <p className="mt-1 font-semibold text-slate-950">
                          {formatKrwForDisplay(reading.cumulativeAmountKrw)}
                        </p>
                      </div>
                    </div>
                  </button>

                  {isSelected && (
                    <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                      {isEditing ? (
                        <form
                          className="space-y-2"
                          onSubmit={(event) => {
                            event.preventDefault();
                            void handleUpdateReading(reading);
                          }}
                        >
                          <label className="block w-full min-w-0">
                            <span className="mb-1 block text-xs font-semibold text-slate-600">일자</span>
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
                              className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
                            />
                          </label>
                          <label className="block w-full min-w-0">
                            <span className="mb-1 block text-xs font-semibold text-slate-600">계량기 수치</span>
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
                              className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
                            />
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            <ActionButton
                              type="submit"
                              disabled={saving || Boolean(mutatingId) || !editMeterValue || !editReadingDate}
                              size="md"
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
                          >
                            수정
                          </ActionButton>
                          <ActionButton
                            type="button"
                            disabled={saving || Boolean(mutatingId)}
                            onClick={() => setPendingDelete(reading)}
                            size="md"
                            variant="danger"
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

      {pendingDelete && (
        <ConfirmDialog
          title="이 계량기 기록을 삭제할까요?"
          details={[
            ["날짜", formatDateLabel(pendingDelete.readingDate)],
            ["계량기", formatMeterDisplay(pendingDelete.meterValue)],
          ]}
          confirmLabel="삭제"
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            const reading = pendingDelete;
            setPendingDelete(null);
            void handleDeleteReading(reading);
          }}
        />
      )}

      {editNotice && (
        <NoticeDialog
          title={editNotice.title}
          description={editNotice.description}
          onClose={() => setEditNotice(null)}
        />
      )}

      {pendingReplacement && (
        <ElectricReplacementDialog
          readingDate={pendingReplacement.draft.readingDate}
          previousValue={formatMeterDisplay(pendingReplacement.existingReading.meterValue)}
          nextValue={formatMeterDisplay(pendingReplacement.draft.meterValue)}
          saving={saving}
          error={saveState.message}
          onCancel={() => {
            if (!mutationPendingRef.current) {
              setPendingReplacement(null);
              setSaveState({ type: "idle", message: "" });
            }
          }}
          onConfirm={() => void saveReading(pendingReplacement.draft, pendingReplacement.existingReading)}
        />
      )}

      {saveCompleteAction && (
        <TransactionSaveCompletePopup
          title={saveCompleteAction === "deleted" ? "삭제 완료" : saveCompleteAction === "updated" ? "수정 완료" : "저장 완료"}
          description={saveCompleteAction === "deleted"
            ? "계량기 기록이 삭제되었습니다."
            : saveCompleteAction === "updated"
              ? "계량기 수치가 수정되었습니다."
              : "계량기 수치가 기록되었습니다."}
          {...(saveCompleteAction === "deleted" ? { icon: Trash2, tone: "danger" as const } : {})}
          onClose={() => setSaveCompleteAction(null)}
        />
      )}
    </div>
  );
}

/** 기록이 속한 달의 첫날·마지막 날(YYYY-MM-DD). 날짜 입력의 min·max로 같은 달만 고르게 한다. */
function getMonthBounds(date: string) {
  const [year, month] = date.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const prefix = date.slice(0, 7);
  return { min: `${prefix}-01`, max: `${prefix}-${String(lastDay).padStart(2, "0")}` };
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

function formatAmount(value: string, currency: CurrencyCode) {
  return formatCurrencyAmount(value, currency);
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
