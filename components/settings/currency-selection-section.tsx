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
      className="space-y-3 border-t border-[var(--border)] pt-4 text-sm text-[var(--text-secondary)]"
      data-pull-refresh-draft={editingCurrency}
      data-pull-refresh-busy={currencySaving}
    >
      <p className="font-semibold text-[var(--foreground)]">통화 선택</p>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <p className="shrink-0 font-semibold text-[var(--foreground)]">
            {editingCurrency ? "선택된 통화" : "저장된 통화"}: {editingCurrency ? currencyDraft : selectedCurrency}
          </p>
          <p className="min-w-0 flex-1 text-right font-semibold tabular-nums text-[var(--text-secondary)]" aria-label={`${editingCurrency ? currencyDraft : selectedCurrency} 환율`}>
            {formatCurrencyToKrwRate(ratesToKrw[editingCurrency ? currencyDraft : selectedCurrency]) || "—"}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={toggleCurrencyEditing}
            disabled={loadingSettings || currencySaving}
            className="h-11 rounded-md bg-[var(--surface-subtle)] px-3 text-sm font-semibold text-[var(--foreground)] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-50"
          >
            {editingCurrency ? "취소" : "수정"}
          </button>
          <button
            type="button"
            onClick={() => void saveCurrency()}
            disabled={!editingCurrency || loadingSettings || currencySaving}
            className="h-11 rounded-md bg-[var(--accent)] px-3 text-sm font-semibold text-[var(--accent-fg)] transition hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:bg-[var(--surface-subtle)] disabled:text-[var(--text-muted)]"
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
            className={`h-11 w-full appearance-none rounded-md border px-3 text-sm placeholder:text-[var(--text-muted)] outline-none transition focus:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${editingCurrency ? "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--foreground)]" : "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)]"}`}
          />
        </label>
        {editingCurrency && currencySearchOpen && (
          <div
            role="listbox"
            aria-label="통화 검색 결과"
            className="max-h-52 space-y-1 overflow-y-auto rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] p-1 shadow-sm"
            onPointerDownCapture={beginCurrencyOptionPointer}
            onPointerUpCapture={releaseCurrencyOptionPointerSoon}
            onPointerCancelCapture={() => { currencyOptionPointerDownRef.current = false; }}
            onTouchStartCapture={beginCurrencyOptionPointer}
            onTouchEndCapture={releaseCurrencyOptionPointerSoon}
            onTouchCancelCapture={() => { currencyOptionPointerDownRef.current = false; }}
          >
            {filteredCurrencyOptions.length === 0 ? (
              <p className="px-3 py-2 text-xs text-[var(--text-muted)]">지원 통화를 찾을 수 없습니다.</p>
            ) : filteredCurrencyOptions.map((option) => (
              <button
                key={option.code}
                type="button"
                role="option"
                aria-selected={currencyDraft === option.code}
                disabled={currencySaving}
                onClick={() => selectCurrencyOption(option)}
                className={[
                  "flex min-h-11 w-full items-center justify-between rounded px-3 text-left text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  currencyDraft === option.code ? "bg-[var(--accent-soft)] text-[var(--accent-strong)]" : "hover:bg-[var(--surface-subtle)]",
                ].join(" ")}
              >
                <span className="font-medium text-[var(--text-secondary)]">{option.nameKo} <span className="text-xs text-[var(--text-muted)]">{option.nameEn}</span></span>
                <span className="font-semibold text-[var(--foreground)]">{option.code}</span>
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
            ? "로컬 테스트 모드입니다. 통화 선택은 이 브라우저에만 저장되며, 환율은 2026-10-14 기준 테스트용 스냅샷입니다."
            : "로컬 테스트 모드입니다. 통화 선택은 이 브라우저에만 저장되며, 서버 기록에는 반영되지 않습니다."}
        </StatusMessage>
      )}
      {currencySaving && <p role="status" className="text-xs text-[var(--text-muted)]">통화 설정을 저장하고 있습니다.</p>}
      {status.message && (
        <StatusMessage role="status" tone={status.type} size="xs" showIcon>
          {status.message}
        </StatusMessage>
      )}
    </section>
  );
}
