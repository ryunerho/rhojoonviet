"use client";

import { useRef, useState } from "react";

import { useAppSettings, type CurrencyOption } from "@/components/settings/app-settings-provider";
import { StatusMessage, type StatusMessageTone } from "@/components/ui/status-message";
import { formatCurrencyToKrwRate } from "@/lib/fx/exchange-rate-display";
import { filterCurrencyOptions } from "@/lib/settings/currency-search";

type StatusState =
  | { type: "idle"; message: "" }
  | { type: StatusMessageTone; message: string };

export function CurrencySelectionSection() {
  const { selectedCurrency, currencyOptions, localQaMode, qaRatesSnapshot, ratesToKrw, updateSelectedCurrency, loadingSettings } = useAppSettings();
  const [currencySearch, setCurrencySearch] = useState("");
  const [currencySearchOpen, setCurrencySearchOpen] = useState(false);
  const [currencyDraft, setCurrencyDraft] = useState(selectedCurrency);
  const [editingCurrency, setEditingCurrency] = useState(false);
  const currencyOptionPointerDownRef = useRef(false);
  const currencyOptionReleaseTimerRef = useRef<number | null>(null);
  const [currencySaving, setCurrencySaving] = useState(false);
  const [status, setStatus] = useState<StatusState>({ type: "idle", message: "" });

  const filteredCurrencyOptions = filterCurrencyOptions(currencyOptions, currencySearch);

  function beginCurrencyOptionPointer() {
    if (currencyOptionReleaseTimerRef.current !== null) {
      window.clearTimeout(currencyOptionReleaseTimerRef.current);
      currencyOptionReleaseTimerRef.current = null;
    }
    currencyOptionPointerDownRef.current = true;
  }

  function releaseCurrencyOptionPointerSoon() {
    if (currencyOptionReleaseTimerRef.current !== null) {
      window.clearTimeout(currencyOptionReleaseTimerRef.current);
    }
    currencyOptionReleaseTimerRef.current = window.setTimeout(() => {
      currencyOptionPointerDownRef.current = false;
      currencyOptionReleaseTimerRef.current = null;
    }, 500);
  }

  function selectCurrencyOption(option: CurrencyOption) {
    if (currencyOptionReleaseTimerRef.current !== null) {
      window.clearTimeout(currencyOptionReleaseTimerRef.current);
      currencyOptionReleaseTimerRef.current = null;
    }
    currencyOptionPointerDownRef.current = false;
    setCurrencyDraft(option.code);
    setCurrencySearch(`${option.nameKo} ${option.code}`);
    setCurrencySearchOpen(false);
  }

  function toggleCurrencyEditing() {
    if (editingCurrency) {
      setEditingCurrency(false);
      setCurrencyDraft(selectedCurrency);
      setCurrencySearch("");
      setCurrencySearchOpen(false);
      setStatus({ type: "idle", message: "" });
      return;
    }

    setCurrencyDraft(selectedCurrency);
    setCurrencySearch("");
    setCurrencySearchOpen(false);
    setEditingCurrency(true);
    setStatus({ type: "idle", message: "" });
  }

  async function saveCurrency() {
    if (!editingCurrency) return;
    setCurrencySaving(true);
    try {
      await updateSelectedCurrency(currencyDraft);
      setEditingCurrency(false);
      setCurrencySearch("");
      setCurrencySearchOpen(false);
      setStatus({ type: "success", message: `기준 통화를 ${currencyDraft}로 변경했습니다.` });
    } catch (error) {
      setStatus({ type: "error", message: error instanceof Error ? error.message : "통화 설정을 저장하지 못했습니다." });
    } finally {
      setCurrencySaving(false);
    }
  }

  return (
    <section
      className="space-y-3 border-t border-slate-100 pt-4 text-sm text-slate-700"
      data-pull-refresh-draft={Boolean(editingCurrency || currencyDraft !== selectedCurrency)}
      data-pull-refresh-busy={currencySaving}
    >
      <p className="font-semibold text-slate-950">통화 선택</p>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <p className="shrink-0 font-semibold text-slate-950">
            {editingCurrency ? "선택된 통화" : "저장된 통화"}: {editingCurrency ? currencyDraft : selectedCurrency}
          </p>
          <p className="min-w-0 flex-1 text-right font-semibold tabular-nums text-slate-700" aria-label={`${editingCurrency ? currencyDraft : selectedCurrency} 환율`}>
            {formatCurrencyToKrwRate(ratesToKrw[editingCurrency ? currencyDraft : selectedCurrency]) || "—"}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={toggleCurrencyEditing}
            disabled={loadingSettings || currencySaving}
            className="h-10 rounded-md bg-slate-100 px-3 text-sm font-semibold text-slate-700 disabled:opacity-50"
          >
            {editingCurrency ? "취소" : "수정"}
          </button>
          <button
            type="button"
            onClick={() => void saveCurrency()}
            disabled={!editingCurrency || loadingSettings || currencySaving}
            className="h-10 rounded-md bg-[var(--accent)] px-3 text-sm font-semibold text-white disabled:bg-slate-100 disabled:text-slate-400"
          >
            {currencySaving ? "저장 중" : "저장"}
          </button>
        </div>
      </div>
      <div
        className="space-y-2"
        onBlur={(event) => {
          if (currencyOptionPointerDownRef.current) return;
          const nextTarget = event.relatedTarget;
          if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) {
            setCurrencySearchOpen(false);
          }
        }}
      >
        <label className="block">
          <input
            type="search"
            aria-label="통화 검색"
            value={currencySearch}
            onChange={(event) => setCurrencySearch(event.target.value)}
            onFocus={() => setCurrencySearchOpen(true)}
            onClick={() => {
              if (editingCurrency) setCurrencySearchOpen(true);
            }}
            placeholder="통화 검색"
            disabled={!editingCurrency || loadingSettings || currencySaving}
            className={`h-11 w-full rounded-md border px-3 text-sm outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] ${editingCurrency ? "border-slate-300 bg-white text-slate-950" : "border-slate-200 bg-slate-100 text-slate-500"}`}
          />
        </label>
        {editingCurrency && currencySearchOpen && (
          <div
            role="listbox"
            aria-label="통화 검색 결과"
            className="max-h-52 space-y-1 overflow-y-auto rounded-md border border-slate-200 bg-white p-1"
            onPointerDownCapture={beginCurrencyOptionPointer}
            onPointerUpCapture={releaseCurrencyOptionPointerSoon}
            onPointerCancelCapture={() => { currencyOptionPointerDownRef.current = false; }}
            onTouchStartCapture={beginCurrencyOptionPointer}
            onTouchEndCapture={releaseCurrencyOptionPointerSoon}
            onTouchCancelCapture={() => { currencyOptionPointerDownRef.current = false; }}
          >
            {filteredCurrencyOptions.length === 0 ? (
              <p className="px-3 py-2 text-xs text-slate-500">지원 통화를 찾을 수 없습니다.</p>
            ) : filteredCurrencyOptions.map((option) => (
              <button
                key={option.code}
                type="button"
                role="option"
                aria-selected={currencyDraft === option.code}
                disabled={currencySaving}
                onClick={() => selectCurrencyOption(option)}
                className="flex min-h-10 w-full items-center justify-between rounded px-3 text-left text-sm hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[var(--accent-soft)]"
              >
                <span className="font-medium text-slate-700">{option.nameKo} <span className="text-xs text-slate-400">{option.nameEn}</span></span>
                <span className="font-semibold text-slate-950">{option.code}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {!loadingSettings && currencyOptions.length === 0 && (
        <StatusMessage tone="error" size="xs">환율 통화 목록을 불러오지 못했습니다.</StatusMessage>
      )}
      {localQaMode && (
        <StatusMessage tone="info" size="xs">
          {qaRatesSnapshot
            ? "로컬 QA 모드입니다. 통화 선택은 이 브라우저에만 저장되며, 환율은 2026-10-14 기준 테스트용 스냅샷입니다."
            : "로컬 QA 모드입니다. 통화 선택은 이 브라우저에만 저장되며, 앱 DB에는 반영되지 않습니다."}
        </StatusMessage>
      )}
      {currencySaving && <p role="status" className="text-xs text-slate-500">통화 설정을 저장하고 있습니다.</p>}
      {status.message && (
        <StatusMessage role="status" tone={status.type} size="xs" showIcon>
          {status.message}
        </StatusMessage>
      )}
    </section>
  );
}
