"use client";

import { Download, FileSpreadsheet, Search, Upload } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";

import { BankMemoRulesSection } from "@/components/database/bank-memo-rules-section";
import { TransactionEditSheet } from "@/components/transactions/transaction-edit-sheet";
import { LogoutButton } from "@/components/auth/logout-button";
import { useTransactionEdit } from "@/components/transactions/use-transaction-edit";
import { ActionButton } from "@/components/ui/action-button";
import { StatusMessage, type StatusMessageTone } from "@/components/ui/status-message";
import { formatIntegerString } from "@/lib/fx/money";
import { formatCurrencyToKrwRate } from "@/lib/fx/exchange-rate-display";
import { invalidateMonthlyTransactionsCache } from "@/lib/client/transaction-cache";
import { TRANSACTIONS_SYNCED_EVENT } from "@/components/pwa/pwa-provider";
import { useAppSettings, type CurrencyOption } from "@/components/settings/app-settings-provider";
import { formatCurrencyAmount } from "@/lib/fx/currency";
import { filterCurrencyOptions } from "@/lib/settings/currency-search";
import type { CalendarTransaction } from "@/types/calendar";
import type { DbExcelCommitResponse, DbExcelPreviewResponse, DbExcelScope } from "@/types/db-excel";

type StatusState =
  | {
      type: "idle";
      message: "";
    }
  | {
      type: StatusMessageTone;
      message: string;
    };

type TransactionSearchResponse = {
  transactions: CalendarTransaction[];
  supabaseConfigured: boolean;
};

const today = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const firstDayOfMonth = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");

  return `${year}-${month}-01`;
};

const maxUploadFileSizeBytes = 2 * 1024 * 1024;

export function DatabaseView() {
  const fieldId = useId();
  const { selectedCurrency, currencyOptions, localQaMode, qaRatesSnapshot, ratesToKrw, updateSelectedCurrency, loadingSettings } = useAppSettings();
  const [currencySearch, setCurrencySearch] = useState("");
  const [currencySearchOpen, setCurrencySearchOpen] = useState(false);
  const [currencyDraft, setCurrencyDraft] = useState(selectedCurrency);
  const [editingCurrency, setEditingCurrency] = useState(false);
  const currencyOptionPointerDownRef = useRef(false);
  const currencyOptionReleaseTimerRef = useRef<number | null>(null);
  const [currencySaving, setCurrencySaving] = useState(false);
  const [scope, setScope] = useState<DbExcelScope>("all");
  const [from, setFrom] = useState(firstDayOfMonth);
  const [to, setTo] = useState(today);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<DbExcelPreviewResponse | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [status, setStatus] = useState<StatusState>({ type: "idle", message: "" });
  const [fileInputError, setFileInputError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<CalendarTransaction[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchSubmitted, setSearchSubmitted] = useState(false);
  const [searchStatus, setSearchStatus] = useState<StatusState>({ type: "idle", message: "" });
  const [searchInputError, setSearchInputError] = useState(false);
  const transactionEdit = useTransactionEdit({
    onMessage: (message) => {
      setSearchStatus(message ? { type: "error", message } : { type: "idle", message: "" });
    },
    onSaved: async () => {
      await refreshSearchResults();
      setSearchStatus({ type: "success", message: "검색 결과를 갱신했습니다." });
    },
    onDeleted: async () => {
      await refreshSearchResults();
      setSearchStatus({ type: "success", message: "항목을 삭제하고 검색 결과를 갱신했습니다." });
    },
  });

  const rangeError = useMemo(() => {
    if (scope === "all") {
      return "";
    }

    if (!from || !to) {
      return "시작일과 종료일을 선택해 주세요.";
    }

    if (from > to) {
      return "시작일은 종료일보다 늦을 수 없습니다.";
    }

    return "";
  }, [from, scope, to]);

  const canCommit = Boolean(preview?.canCommit && preview.previewToken && file && confirmed && !committing);
  const visibleFileInputError = Boolean(fileInputError && fileInputError === status.message);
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
      resetPreview();
      setSearchResults([]);
      setSearchSubmitted(false);
      setStatus({ type: "success", message: `기준 통화를 ${currencyDraft}로 변경했습니다.` });
    } catch (error) {
      setStatus({ type: "error", message: error instanceof Error ? error.message : "통화 설정을 저장하지 못했습니다." });
    } finally {
      setCurrencySaving(false);
    }
  }

  function handleScopeChange(nextScope: DbExcelScope) {
    setScope(nextScope);
    resetPreview();
  }

  function handleFileChange(nextFile: File | null) {
    setFileInputError("");
    if (nextFile && nextFile.size > maxUploadFileSizeBytes) {
      setFile(null);
      resetPreview();
      setStatus({ type: "error", message: "Excel 파일 크기는 최대 2MB까지 업로드할 수 있습니다." });
      setFileInputError("Excel 파일 크기는 최대 2MB까지 업로드할 수 있습니다.");
      return;
    }

    setFile(nextFile);
    resetPreview();
  }

  async function handleDownload() {
    setStatus({ type: "idle", message: "" });

    if (rangeError) {
      setStatus({ type: "error", message: rangeError });
      return;
    }

    setDownloading(true);

    try {
      const params = new URLSearchParams({ scope });
      params.set("currency", selectedCurrency);

      if (scope === "range") {
        params.set("from", from);
        params.set("to", to);
      }

      const response = await fetch(`/api/transactions/export?${params.toString()}`, {
        cache: "no-store",
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? "Excel 다운로드에 실패했습니다.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = scope === "all" ? `transactions-${selectedCurrency}-all.xlsx` : `transactions-${selectedCurrency}-${from}_${to}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      setStatus({ type: "success", message: "Excel 다운로드를 시작했습니다." });
    } catch (error) {
      setStatus({
        type: "error",
        message: error instanceof Error ? error.message : "Excel 다운로드에 실패했습니다.",
      });
    } finally {
      setDownloading(false);
    }
  }

  async function handlePreview() {
    setStatus({ type: "idle", message: "" });
    setConfirmed(false);

    if (rangeError) {
      setStatus({ type: "error", message: rangeError });
      return;
    }

    if (!file) {
      setStatus({ type: "error", message: "업로드할 Excel 파일을 선택해 주세요." });
      setFileInputError("업로드할 Excel 파일을 선택해 주세요.");
      return;
    }

    setPreviewing(true);

    try {
      const formData = buildUploadFormData(file);
      const response = await fetch("/api/transactions/import/preview", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? "업로드 미리보기에 실패했습니다.");
      }

      const payload = (await response.json()) as DbExcelPreviewResponse;
      setPreview(payload);
      setStatus({
        type: payload.canCommit ? "success" : "info",
        message: payload.errors.length > 0 ? "업로드 파일에서 오류를 확인했습니다." : "미리보기가 준비되었습니다.",
      });
    } catch (error) {
      setPreview(null);
      setStatus({
        type: "error",
        message: error instanceof Error ? error.message : "업로드 미리보기에 실패했습니다.",
      });
    } finally {
      setPreviewing(false);
    }
  }

  async function handleCommit() {
    if (!file || !preview) {
      return;
    }

    setStatus({ type: "idle", message: "" });
    setCommitting(true);

    try {
      const response = await fetch("/api/transactions/import/commit", {
        method: "POST",
        body: buildUploadFormData(file, preview.previewToken),
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? "Excel 업로드 반영에 실패했습니다.");
      }

      const payload = (await response.json()) as DbExcelCommitResponse;
      setStatus({
        type: "success",
        message: `반영 완료: 기존 ${payload.deletedRows}건 삭제, 신규 ${payload.insertedRows}건 삽입`,
      });
      setPreview(null);
      setConfirmed(false);
      invalidateMonthlyTransactionsCache();
      window.dispatchEvent(new CustomEvent(TRANSACTIONS_SYNCED_EVENT));
      if (searchSubmitted && searchQuery.trim()) {
        await refreshSearchResults(searchQuery.trim()).catch(() => {
          setSearchResults([]);
          setSearchSubmitted(false);
          setSearchStatus({
            type: "info",
            message: "Excel 반영은 완료되었지만 기존 검색 결과는 초기화했습니다. 다시 검색해 주세요.",
          });
        });
      }
    } catch (error) {
      setStatus({
        type: "error",
        message: error instanceof Error ? error.message : "Excel 업로드 반영에 실패했습니다.",
      });
    } finally {
      setCommitting(false);
    }
  }

  function buildUploadFormData(uploadFile: File, previewToken?: string | null) {
    const formData = new FormData();
    formData.set("scope", scope);
    formData.set("currency", selectedCurrency);

    if (scope === "range") {
      formData.set("from", from);
      formData.set("to", to);
    }

    formData.set("file", uploadFile);

    if (previewToken) {
      formData.set("preview_token", previewToken);
    }

    return formData;
  }

  function resetPreview() {
    setPreview(null);
    setConfirmed(false);
    setStatus({ type: "idle", message: "" });
  }

  async function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const keyword = searchQuery.trim();
    setSearchSubmitted(false);
    setSearchInputError(false);
    setSearchStatus({ type: "idle", message: "" });

    if (!keyword) {
      setSearchInputError(true);
      setSearchResults([]);
      setSearchStatus({ type: "error", message: "검색어를 입력해 주세요." });
      return;
    }

    setSearching(true);

    try {
      await refreshSearchResults(keyword);
    } catch (error) {
      setSearchResults([]);
      setSearchStatus({
        type: "error",
        message: error instanceof Error ? error.message : "검색에 실패했습니다.",
      });
    } finally {
      setSearching(false);
    }
  }

  async function refreshSearchResults(keyword = searchQuery.trim()) {
    const payload = await fetchSearchResults(keyword);
    setSearchResults(payload.transactions);
    setSearchSubmitted(true);

    if (!payload.supabaseConfigured) {
      setSearchStatus({ type: "error", message: "Supabase 환경변수가 없어 검색할 수 없습니다." });
    }
  }

  async function fetchSearchResults(keyword: string) {
    const params = new URLSearchParams({ memo: keyword, currency: selectedCurrency });
    const response = await fetch(`/api/transactions/search?${params.toString()}`, {
      cache: "no-store",
    });

    if (!response.ok) {
      const payload = (await response.json()) as { error?: string };
      throw new Error(payload.error ?? "검색에 실패했습니다.");
    }

    return (await response.json()) as TransactionSearchResponse;
  }

  return (
    <div className="space-y-5 text-sm text-slate-700"
      data-pull-refresh-draft={Boolean(file || preview || searchQuery || editingCurrency || currencyDraft !== selectedCurrency || transactionEdit.editingTransaction || scope !== "all" || from !== firstDayOfMonth() || to !== today())}
      data-pull-refresh-busy={downloading || previewing || committing || searching || currencySaving || transactionEdit.saving || transactionEdit.deleting}>
      <section className="space-y-3">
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
      </section>

      <section className="space-y-3 border-t border-slate-100 pt-4">
        <div>
          <label htmlFor={`${fieldId}-search`} className="block font-semibold text-slate-950">메모 검색</label>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            소비 내역의 메모에 포함된 단어를 기준으로 최대 50건까지 검색합니다.
          </p>
        </div>

        <form className="grid grid-cols-[minmax(0,1fr)_auto] gap-2" onSubmit={handleSearch}>
          <input
            type="search"
            id={`${fieldId}-search`}
            value={searchQuery}
            aria-invalid={searchInputError}
            aria-describedby={searchInputError ? `${fieldId}-search-error` : undefined}
            onChange={(event) => {
              setSearchQuery(event.target.value);
              setSearchInputError(false);
              setSearchStatus({ type: "idle", message: "" });
            }}
            className="h-11 min-w-0 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
            placeholder="메모 검색"
          />
          <ActionButton
            type="submit"
            disabled={searching}
            fullWidth={false}
            size="md"
            variant="dark"
          >
            <Search className="h-4 w-4" />
            {searching ? "검색 중" : "검색"}
          </ActionButton>
        </form>

        {searchStatus.message && (
          <StatusMessage id={searchInputError ? `${fieldId}-search-error` : undefined} role={searchStatus.type === "error" ? "alert" : "status"} tone={searchStatus.type} size="xs" showIcon>
            {searchStatus.message}
          </StatusMessage>
        )}

        {searching && (
          <p role="status" aria-atomic="true" className="rounded-md bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500">
            검색 중입니다.
          </p>
        )}

        {searchSubmitted && !searching && searchResults.length === 0 && !searchStatus.message && (
          <p role="status" aria-atomic="true" className="rounded-md bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500">
            검색 결과가 없습니다.
          </p>
        )}

        {searchResults.length > 0 && (
          <div className="space-y-2">
            {searchResults.map((transaction) => (
              <button
                key={transaction.id}
                type="button"
                onClick={() => {
                  transactionEdit.openEdit(transaction);
                  setSearchStatus({ type: "idle", message: "" });
                }}
                className="block w-full rounded-md border border-slate-200 bg-white p-3 text-left transition hover:border-[var(--accent)] hover:bg-slate-50 focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-soft)]"
              >
                <div className="mb-2 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-950">{transaction.spentDate}</p>
                    <p className="mt-0.5 text-xs font-medium text-slate-500">{transaction.category}</p>
                  </div>
                  <div className="shrink-0 text-right text-xs font-semibold text-slate-700">
                    <p>{formatCurrencyAmount(transaction.inputAmount ?? transaction.amountVnd, transaction.inputCurrency)}</p>
                    <p className="mt-0.5">{formatIntegerString(transaction.amountKrw)} KRW</p>
                  </div>
                </div>
                <p className="break-words rounded-md bg-slate-50 px-2 py-2 text-xs leading-5 text-slate-600">
                  {transaction.memo}
                </p>
              </button>
            ))}
          </div>
        )}
      </section>

      <BankMemoRulesSection />

      <section className="space-y-3 border-t border-slate-100 pt-4">
        <div className="flex items-center gap-2 text-slate-950">
          <FileSpreadsheet className="h-4 w-4 text-[var(--accent-strong)]" />
          <h2 className="text-base font-semibold">거래 데이터 관리</h2>
        </div>

        <div className="grid grid-cols-2 rounded-md bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => handleScopeChange("all")}
            className={[
              "h-10 rounded-md text-sm font-semibold transition",
              scope === "all" ? "bg-white text-slate-950 shadow-sm" : "text-slate-500",
            ].join(" ")}
          >
            전체 기간
          </button>
          <button
            type="button"
            onClick={() => handleScopeChange("range")}
            className={[
              "h-10 rounded-md text-sm font-semibold transition",
              scope === "range" ? "bg-white text-slate-950 shadow-sm" : "text-slate-500",
            ].join(" ")}
          >
            특정 기간
          </button>
        </div>

        {scope === "range" && (
          <div className="grid grid-cols-2 gap-3">
            <label>
              <span className="mb-1 block text-xs font-semibold text-slate-500">시작일</span>
              <input
                type="date"
                value={from}
                aria-invalid={Boolean(rangeError)}
                aria-describedby={rangeError ? `${fieldId}-range-error` : undefined}
                onChange={(event) => {
                  setFrom(event.target.value);
                  resetPreview();
                }}
                className="h-11 w-full rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
              />
            </label>
            <label>
              <span className="mb-1 block text-xs font-semibold text-slate-500">종료일</span>
              <input
                type="date"
                value={to}
                aria-invalid={Boolean(rangeError)}
                aria-describedby={rangeError ? `${fieldId}-range-error` : undefined}
                onChange={(event) => {
                  setTo(event.target.value);
                  resetPreview();
                }}
                className="h-11 w-full rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
              />
            </label>
          </div>
        )}

        {rangeError && <p id={`${fieldId}-range-error`} className="text-xs font-semibold text-red-600">{rangeError}</p>}
      </section>

      <section className="space-y-3 border-t border-slate-100 pt-4">
        <div>
          <p className="font-semibold text-slate-950">Excel 다운로드</p>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            {selectedCurrency}로 입력한 내역을 선택한 기간에서 Excel(.xlsx) 파일로 내려받습니다.
          </p>
        </div>
        <ActionButton
          type="button"
          onClick={handleDownload}
          disabled={downloading || Boolean(rangeError)}
        >
          <Download className="h-4 w-4" />
          {downloading ? "다운로드 중" : "다운로드"}
        </ActionButton>
      </section>

      <section className="space-y-3 border-t border-slate-100 pt-4">
        <div>
          <p className="font-semibold text-slate-950">Excel 업로드</p>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            업로드 직후에는 DB를 변경하지 않습니다. 미리보기 후 선택 기간의 {selectedCurrency} 내역만 교체합니다.
          </p>
        </div>

        <label className="block">
          <span id={`${fieldId}-file-label`} className="mb-1 block text-xs font-semibold text-slate-500">Excel 파일</span>
          <input
            type="file"
            aria-labelledby={`${fieldId}-file-label`}
            aria-invalid={visibleFileInputError}
            aria-describedby={`${fieldId}-file-hint${visibleFileInputError ? ` ${fieldId}-file-error` : ""}`}
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(event) => handleFileChange(event.target.files?.[0] ?? null)}
            className="block w-full text-sm text-slate-600 file:mr-3 file:h-10 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:text-sm file:font-semibold file:text-slate-700"
          />
          <span id={`${fieldId}-file-hint`} className="mt-1 block text-xs text-slate-500">최대 2MB, 5,000행까지 업로드할 수 있습니다.</span>
        </label>

        <ActionButton
          type="button"
          onClick={handlePreview}
          disabled={previewing || Boolean(rangeError)}
          variant="outline"
        >
          <Upload className="h-4 w-4" />
          {previewing ? "미리보기 생성 중" : "업로드 미리보기"}
        </ActionButton>
      </section>

      {status.message && (
        <StatusMessage id={visibleFileInputError ? `${fieldId}-file-error` : undefined} role={visibleFileInputError ? "alert" : "status"} tone={status.type} size="xs" showIcon>
          {status.message}
        </StatusMessage>
      )}

      {preview && (
        <section className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-slate-950">업로드 미리보기</p>
              <p className="mt-1 text-xs text-slate-500">
                {preview.scope === "all" ? `${preview.currency} 전체 기간 교체` : `${preview.from} ~ ${preview.to} · ${preview.currency} 교체`}
              </p>
            </div>
            <span
              className={[
                "rounded-md px-2 py-1 text-xs font-semibold",
                preview.canCommit ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700",
              ].join(" ")}
            >
              {preview.canCommit ? "반영 가능" : "확인 필요"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <Metric label="총 행" value={preview.totalRows} />
            <Metric label="유효 행" value={preview.validRows} />
            <Metric label="오류 행" value={preview.errorRows} />
            <Metric label="삭제 예정" value={preview.existingRowsToReplace} />
          </div>

          {!preview.supabaseConfigured && (
            <StatusMessage tone="error" size="xs">
              Supabase 환경변수가 없어 DB 반영을 할 수 없습니다.
            </StatusMessage>
          )}

          {preview.supabaseConfigured && !preview.commitAuthorizationConfigured && (
            <StatusMessage tone="error" size="xs">
              APP_SESSION_SECRET가 없어 미리보기를 DB에 반영할 수 없습니다.
            </StatusMessage>
          )}

          {preview.errors.length > 0 && (
            <div className="max-h-44 space-y-2 overflow-y-auto rounded-md bg-white p-2">
              {preview.errors.map((error, index) => (
                <p key={`${error.row ?? "global"}-${error.column ?? "file"}-${index}`} className="text-xs leading-5 text-red-700">
                  {error.row ? `${error.row}행` : "파일"} {error.column ? `(${error.column})` : ""}: {error.message}
                </p>
              ))}
            </div>
          )}

          <label className="flex gap-2 rounded-md bg-white p-3 text-xs font-semibold leading-5 text-slate-700">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={!preview.canCommit}
              onChange={(event) => setConfirmed(event.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
            />
            <span>
              미리보기 내용을 확인했으며, 선택한 통화 {selectedCurrency}의 범위 내 기존 데이터만 Excel 데이터로 교체합니다.
            </span>
          </label>

          <ActionButton
            type="button"
            onClick={handleCommit}
            disabled={!canCommit}
            variant="dark"
          >
            {committing ? "반영 중" : "미리보기 내용으로 DB 반영"}
          </ActionButton>
        </section>
      )}

      {transactionEdit.editingTransaction && (
        <TransactionEditSheet
          transaction={transactionEdit.editingTransaction}
          saving={transactionEdit.saving}
          deleting={transactionEdit.deleting}
          onClose={transactionEdit.closeEdit}
          onSave={transactionEdit.saveEdit}
          onDelete={transactionEdit.deleteEdit}
        />
      )}

      <section className="space-y-3 border-t border-slate-100 pt-4">
        <div>
          <p className="font-semibold text-slate-950">접근 제어</p>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            이 기기의 앱 세션과 저장된 앱 화면 캐시를 정리합니다. 오프라인 입력 대기열은 삭제하지 않습니다.
          </p>
        </div>
        <LogoutButton />
      </section>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md bg-white px-3 py-2">
      <p className="text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-semibold text-slate-950">{value.toLocaleString("en-US")}</p>
    </div>
  );
}
