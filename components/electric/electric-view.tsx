"use client";

import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

import { formatMeterDisplay } from "@/components/electric/electric-meter-format";
import { ElectricMonthSummary } from "@/components/electric/electric-month-summary";
import { ElectricRateForm } from "@/components/electric/electric-rate-form";
import { ElectricReadingForm } from "@/components/electric/electric-reading-form";
import { ElectricReadingHistory } from "@/components/electric/electric-reading-history";
import { ElectricReplacementDialog } from "@/components/electric/electric-replacement-dialog";
import { useElectricMutations } from "@/components/electric/use-electric-mutations";
import { useElectricReadings } from "@/components/electric/use-electric-readings";
import { useAppSettings } from "@/components/settings/app-settings-provider";
import { TransactionSaveCompletePopup } from "@/components/transactions/transaction-save-complete-popup";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { NoticeDialog } from "@/components/ui/notice-dialog";
import { StatusMessage } from "@/components/ui/status-message";
import { addMonths, formatDateLabel } from "@/lib/calendar/date";
import { DEFAULT_ELECTRICITY_RATE_SETTINGS } from "@/lib/electric/constants";
import { formatCurrencyAmount, sanitizeCurrencyAmount, type CurrencyCode } from "@/lib/fx/currency";
import { convertCurrencyToKrw, convertKrwToCurrency } from "@/lib/fx/money";
import type { ElectricMeterReading } from "@/types/electric";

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
  const [selectedReadingId, setSelectedReadingId] = useState<string | null>(null);
  const [editingReadingId, setEditingReadingId] = useState<string | null>(null);
  const [editMeterValue, setEditMeterValue] = useState("");
  const [editReadingDate, setEditReadingDate] = useState("");
  const [pendingDelete, setPendingDelete] = useState<ElectricMeterReading | null>(null);
  const electricQuery = useElectricReadings();
  // 쓰기 4곳(단가·기록 저장·수정·삭제)의 진행 상태와 결과는 controller hook이 맡는다 (Task 92).
  const mutations = useElectricMutations({
    electricQuery,
    ratesForSaving,
    onRateSaved: () => {
      setEditingRate(false);
      setEditingRateVersion(null);
    },
    onReadingSaved: () => setMeterValue(""),
    onReadingsChanged: () => {
      setSelectedReadingId(null);
      setEditingReadingId(null);
      setEditMeterValue("");
    },
  });
  const {
    saving,
    rateSaving,
    mutatingId,
    saveState,
    setSaveState,
    saveCompleteAction,
    pendingReplacement,
    editNotice,
  } = mutations;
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
    await mutations.saveRate(amount, selectedCurrency);
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (mutations.isMutationPending() || pendingReplacement) {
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

    await mutations.saveReading({ readingDate, meterValue });
  }

  return (
    <div className="space-y-5" data-pull-refresh-draft={Boolean(meterValue || editingReadingId || pendingReplacement || pendingDelete || editNotice || isEditingRate || readingDate !== todayValue)} data-pull-refresh-busy={saving || rateSaving || Boolean(mutatingId)}>
      <ElectricRateForm
        isEditingRate={isEditingRate}
        rateDraft={rateDraft}
        rateSaving={rateSaving}
        displayedRate={displayedRate}
        selectedCurrency={selectedCurrency}
        selectedCurrencyVersion={selectedCurrencyVersion}
        setRateDraft={setRateDraft}
        setEditingRate={setEditingRate}
        setEditingRateVersion={setEditingRateVersion}
        setSaveState={setSaveState}
        saveElectricityRate={saveElectricityRate}
      />

      <ElectricReadingForm
        handleSave={handleSave}
        saving={saving}
        pendingReplacement={pendingReplacement}
        readingDate={readingDate}
        setReadingDate={setReadingDate}
        meterValue={meterValue}
        setMeterValue={setMeterValue}
        setSaveState={setSaveState}
        latestMeterHint={latestMeterHint}
        electricQuery={electricQuery}
        canSave={canSave}
        ratePending={ratePending}
      />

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

      <ElectricMonthSummary
        monthNavDisabled={monthNavDisabled}
        changeViewedMonth={changeViewedMonth}
        viewedMonth={viewedMonth}
        lastMonth={lastMonth}
        currency={currency}
        selectedCurrency={selectedCurrency}
        selectedCurrencyVersion={selectedCurrencyVersion}
        setCurrencySelection={setCurrencySelection}
        summary={summary}
        displayedTotalAmount={displayedTotalAmount}
        displayedAverageAmount={displayedAverageAmount}
      />

      <ElectricReadingHistory
        loading={loading}
        data={data}
        readings={readings}
        displayedReadings={displayedReadings}
        selectedReadingId={selectedReadingId}
        setSelectedReadingId={setSelectedReadingId}
        editingReadingId={editingReadingId}
        setEditingReadingId={setEditingReadingId}
        editMeterValue={editMeterValue}
        setEditMeterValue={setEditMeterValue}
        editReadingDate={editReadingDate}
        setEditReadingDate={setEditReadingDate}
        setPendingDelete={setPendingDelete}
        saving={saving}
        mutatingId={mutatingId}
        pendingReplacement={pendingReplacement}
        setSaveState={setSaveState}
        formatKrwForDisplay={formatKrwForDisplay}
        mutations={mutations}
      />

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
            void mutations.deleteReading(reading);
          }}
        />
      )}

      {editNotice && (
        <NoticeDialog
          title={editNotice.title}
          description={editNotice.description}
          onClose={mutations.closeEditNotice}
        />
      )}

      {pendingReplacement && (
        <ElectricReplacementDialog
          readingDate={pendingReplacement.draft.readingDate}
          previousValue={formatMeterDisplay(pendingReplacement.existingReading.meterValue)}
          nextValue={formatMeterDisplay(pendingReplacement.draft.meterValue)}
          saving={saving}
          error={saveState.message}
          onCancel={mutations.cancelReplacement}
          onConfirm={() => void mutations.saveReading(pendingReplacement.draft, pendingReplacement.existingReading)}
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
          onClose={mutations.closeSaveComplete}
        />
      )}
    </div>
  );
}

function formatAmount(value: string, currency: CurrencyCode) {
  return formatCurrencyAmount(value, currency);
}
