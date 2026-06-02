"use client";

import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Search, Upload, X } from "lucide-react";
import { useMemo, useState } from "react";

import type { CurrencyCode } from "@/lib/fx/currency";
import {
  convertKrwToVnd,
  convertVndToKrw,
  formatIntegerAmount,
  formatIntegerString,
  sanitizeIntegerInput,
} from "@/lib/fx/money";
import { preserveFormattedNumberCaret } from "@/lib/input/caret";
import type { CalendarTransaction } from "@/types/calendar";
import type { DbExcelCommitResponse, DbExcelPreviewResponse, DbExcelScope } from "@/types/db-excel";
import { SPENDING_CATEGORIES, type SpendingCategory } from "@/types/transactions";

type StatusState =
  | {
      type: "idle";
      message: "";
    }
  | {
      type: "success" | "error" | "info";
      message: string;
    };

type TransactionSearchResponse = {
  transactions: CalendarTransaction[];
  supabaseConfigured: boolean;
};

type EditTransactionState = {
  spentDate: string;
  category: SpendingCategory;
  amountVnd: string;
  amountKrw: string;
  activeCurrency: CurrencyCode | null;
  memo: string;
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

export function DatabasePlaceholder() {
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
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<CalendarTransaction[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchSubmitted, setSearchSubmitted] = useState(false);
  const [searchStatus, setSearchStatus] = useState<StatusState>({ type: "idle", message: "" });
  const [editingTransaction, setEditingTransaction] = useState<CalendarTransaction | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editDeleting, setEditDeleting] = useState(false);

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

  const canCommit = Boolean(preview?.canCommit && file && confirmed && !committing);

  function handleScopeChange(nextScope: DbExcelScope) {
    setScope(nextScope);
    resetPreview();
  }

  function handleFileChange(nextFile: File | null) {
    if (nextFile && nextFile.size > maxUploadFileSizeBytes) {
      setFile(null);
      resetPreview();
      setStatus({ type: "error", message: "Excel 파일 크기는 최대 2MB까지 업로드할 수 있습니다." });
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
      link.download = scope === "all" ? "transactions-all.xlsx" : `transactions-${from}_${to}.xlsx`;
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
        body: buildUploadFormData(file),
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
    } catch (error) {
      setStatus({
        type: "error",
        message: error instanceof Error ? error.message : "Excel 업로드 반영에 실패했습니다.",
      });
    } finally {
      setCommitting(false);
    }
  }

  function buildUploadFormData(uploadFile: File) {
    const formData = new FormData();
    formData.set("scope", scope);

    if (scope === "range") {
      formData.set("from", from);
      formData.set("to", to);
    }

    formData.set("file", uploadFile);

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
    setSearchStatus({ type: "idle", message: "" });

    if (!keyword) {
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
    const params = new URLSearchParams({ memo: keyword });
    const response = await fetch(`/api/transactions/search?${params.toString()}`, {
      cache: "no-store",
    });

    if (!response.ok) {
      const payload = (await response.json()) as { error?: string };
      throw new Error(payload.error ?? "검색에 실패했습니다.");
    }

    return (await response.json()) as TransactionSearchResponse;
  }

  async function handleSaveEdit(next: EditTransactionState) {
    if (!editingTransaction || !next.activeCurrency) {
      return;
    }

    setSearchStatus({ type: "idle", message: "" });
    setEditSaving(true);

    try {
      const response = await fetch(`/api/transactions/${editingTransaction.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          spentDate: next.spentDate,
          category: next.category,
          amountVnd: sanitizeIntegerInput(next.amountVnd),
          amountKrw: sanitizeIntegerInput(next.amountKrw),
          inputCurrency: next.activeCurrency,
          inputAmount: next.activeCurrency === "VND"
            ? sanitizeIntegerInput(next.amountVnd)
            : sanitizeIntegerInput(next.amountKrw),
          memo: next.memo.trim() || null,
        }),
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? "수정에 실패했습니다.");
      }

      setEditingTransaction(null);
      await refreshSearchResults();
      setSearchStatus({ type: "success", message: "검색 결과를 갱신했습니다." });
    } catch (error) {
      setSearchStatus({
        type: "error",
        message: error instanceof Error ? error.message : "수정에 실패했습니다.",
      });
    } finally {
      setEditSaving(false);
    }
  }

  async function handleDeleteEdit() {
    if (!editingTransaction) {
      return;
    }

    const confirmedDelete = window.confirm("정말 삭제하시겠습니까?");

    if (!confirmedDelete) {
      return;
    }

    setSearchStatus({ type: "idle", message: "" });
    setEditDeleting(true);

    try {
      const response = await fetch(`/api/transactions/${editingTransaction.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? "삭제에 실패했습니다.");
      }

      setEditingTransaction(null);
      await refreshSearchResults();
      setSearchStatus({ type: "success", message: "항목을 삭제하고 검색 결과를 갱신했습니다." });
    } catch (error) {
      setSearchStatus({
        type: "error",
        message: error instanceof Error ? error.message : "삭제에 실패했습니다.",
      });
    } finally {
      setEditDeleting(false);
    }
  }

  return (
    <div className="space-y-5 text-sm text-slate-700">
      <section className="space-y-3">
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
                onChange={(event) => {
                  setTo(event.target.value);
                  resetPreview();
                }}
                className="h-11 w-full rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
              />
            </label>
          </div>
        )}

        {rangeError && <p className="text-xs font-semibold text-red-600">{rangeError}</p>}
      </section>

      <section className="space-y-3 border-t border-slate-100 pt-4">
        <div>
          <p className="font-semibold text-slate-950">Excel 다운로드</p>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            현재 선택한 기간의 transactions 데이터를 `.xlsx` 파일로 내려받습니다.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownload}
          disabled={downloading || Boolean(rangeError)}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-md bg-[var(--accent)] px-4 font-semibold text-white transition hover:bg-[var(--accent-strong)] disabled:bg-slate-300 disabled:text-slate-500"
        >
          <Download className="h-4 w-4" />
          {downloading ? "다운로드 중" : "다운로드"}
        </button>
      </section>

      <section className="space-y-3 border-t border-slate-100 pt-4">
        <div>
          <p className="font-semibold text-slate-950">Excel 업로드</p>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            업로드 직후에는 DB를 변경하지 않고, 미리보기 확인 후 선택한 범위만 교체합니다.
          </p>
        </div>

        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-slate-500">Excel 파일</span>
          <input
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(event) => handleFileChange(event.target.files?.[0] ?? null)}
            className="block w-full text-sm text-slate-600 file:mr-3 file:h-10 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:text-sm file:font-semibold file:text-slate-700"
          />
          <span className="mt-1 block text-xs text-slate-500">최대 2MB, 5,000행까지 업로드할 수 있습니다.</span>
        </label>

        <button
          type="button"
          onClick={handlePreview}
          disabled={previewing || Boolean(rangeError)}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-md border border-[var(--accent)] bg-white px-4 font-semibold text-[var(--accent-strong)] transition disabled:border-slate-300 disabled:text-slate-400"
        >
          <Upload className="h-4 w-4" />
          {previewing ? "미리보기 생성 중" : "업로드 미리보기"}
        </button>
      </section>

      {status.message && (
        <div
          role="status"
          className={[
            "flex gap-2 rounded-md px-3 py-2 text-xs font-semibold leading-5",
            status.type === "success" ? "bg-emerald-50 text-emerald-700" : "",
            status.type === "error" ? "bg-red-50 text-red-700" : "",
            status.type === "info" ? "bg-amber-50 text-amber-700" : "",
          ].join(" ")}
        >
          {status.type === "success" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : null}
          {status.type !== "success" ? <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> : null}
          <span>{status.message}</span>
        </div>
      )}

      {preview && (
        <section className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-slate-950">업로드 미리보기</p>
              <p className="mt-1 text-xs text-slate-500">
                {preview.scope === "all" ? "전체 기간 교체" : `${preview.from} ~ ${preview.to} 교체`}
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
            <p className="rounded-md bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              Supabase 환경변수가 없어 DB 반영을 할 수 없습니다.
            </p>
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
              미리보기 내용을 확인했으며, 선택한 범위의 기존 데이터를 삭제하고 Excel 데이터로 교체합니다.
            </span>
          </label>

          <button
            type="button"
            onClick={handleCommit}
            disabled={!canCommit}
            className="h-12 w-full rounded-md bg-slate-950 px-4 font-semibold text-white transition disabled:bg-slate-300 disabled:text-slate-500"
          >
            {committing ? "반영 중" : "미리보기 내용으로 DB 반영"}
          </button>
        </section>
      )}

      <section className="space-y-3 border-t border-slate-100 pt-4">
        <div>
          <p className="font-semibold text-slate-950">메모 검색</p>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            transactions의 memo에 포함된 단어를 기준으로 최대 50건까지 검색합니다.
          </p>
        </div>

        <form className="grid grid-cols-[minmax(0,1fr)_auto] gap-2" onSubmit={handleSearch}>
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => {
              setSearchQuery(event.target.value);
              setSearchStatus({ type: "idle", message: "" });
            }}
            className="h-11 min-w-0 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
            placeholder="메모 검색"
          />
          <button
            type="submit"
            disabled={searching}
            className="flex h-11 items-center justify-center gap-1.5 rounded-md bg-slate-950 px-3 text-sm font-semibold text-white transition disabled:bg-slate-300 disabled:text-slate-500"
          >
            <Search className="h-4 w-4" />
            {searching ? "검색 중" : "검색"}
          </button>
        </form>

        {searchStatus.message && (
          <div
            role="status"
            className={[
              "flex gap-2 rounded-md px-3 py-2 text-xs font-semibold leading-5",
              searchStatus.type === "success" ? "bg-emerald-50 text-emerald-700" : "",
              searchStatus.type === "error" ? "bg-red-50 text-red-700" : "",
              searchStatus.type === "info" ? "bg-amber-50 text-amber-700" : "",
            ].join(" ")}
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{searchStatus.message}</span>
          </div>
        )}

        {searching && (
          <p className="rounded-md bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500">
            검색 중입니다.
          </p>
        )}

        {searchSubmitted && !searching && searchResults.length === 0 && !searchStatus.message && (
          <p className="rounded-md bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500">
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
                  setEditingTransaction(transaction);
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
                    <p>{formatIntegerString(transaction.amountVnd)} VND</p>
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

      {editingTransaction && (
        <EditTransactionSheet
          transaction={editingTransaction}
          saving={editSaving}
          deleting={editDeleting}
          onClose={() => setEditingTransaction(null)}
          onSave={handleSaveEdit}
          onDelete={handleDeleteEdit}
        />
      )}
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

function EditTransactionSheet({
  transaction,
  saving,
  deleting,
  onClose,
  onSave,
  onDelete,
}: {
  transaction: CalendarTransaction;
  saving: boolean;
  deleting: boolean;
  onClose: () => void;
  onSave: (next: EditTransactionState) => void;
  onDelete: () => void;
}) {
  const [form, setForm] = useState<EditTransactionState>({
    spentDate: transaction.spentDate,
    category: transaction.category,
    amountVnd: transaction.amountVnd,
    amountKrw: transaction.amountKrw,
    activeCurrency: transaction.inputCurrency,
    memo: transaction.memo ?? "",
  });

  function handleVndChange(value: string) {
    const nextAmount = sanitizeIntegerInput(value);

    setForm((prev) => ({
      ...prev,
      amountVnd: nextAmount,
      amountKrw: nextAmount ? convertVndToKrw(nextAmount, transaction.vndToKrw) : "",
      activeCurrency: nextAmount ? "VND" : null,
    }));
  }

  function handleKrwChange(value: string) {
    const nextAmount = sanitizeIntegerInput(value);

    setForm((prev) => ({
      ...prev,
      amountVnd: nextAmount ? convertKrwToVnd(nextAmount, transaction.vndToKrw) : "",
      amountKrw: nextAmount,
      activeCurrency: nextAmount ? "KRW" : null,
    }));
  }

  return (
    <div className="absolute inset-0 z-40 flex items-end bg-slate-950/35">
      <div className="w-full rounded-t-2xl bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-[var(--accent-strong)]">소비 수정</p>
            <h2 className="text-xl font-semibold text-slate-950">{transaction.spentDate}</h2>
          </div>
          <button
            type="button"
            aria-label="닫기"
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-md bg-slate-100 text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3">
          <label className="block w-full min-w-0">
            <span className="mb-1 block text-xs font-semibold text-slate-600">카테고리</span>
            <select
              value={form.category}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, category: event.target.value as SpendingCategory }))
              }
              className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[var(--accent)]"
            >
              {SPENDING_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>

          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-slate-600">금액</legend>
            <div className="grid grid-cols-2 gap-2">
              <label className="block w-full min-w-0">
                <span className="mb-1 block text-xs font-medium text-slate-500">VND</span>
                <input
                  inputMode="numeric"
                  value={formatIntegerAmount(form.amountVnd)}
                  disabled={form.activeCurrency === "KRW"}
                  onChange={(event) => {
                    preserveFormattedNumberCaret(event.currentTarget);
                    handleVndChange(event.currentTarget.value);
                  }}
                  className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold outline-none focus:border-[var(--accent)] disabled:bg-slate-100 disabled:text-slate-500"
                />
              </label>
              <label className="block w-full min-w-0">
                <span className="mb-1 block text-xs font-medium text-slate-500">KRW</span>
                <input
                  inputMode="numeric"
                  value={formatIntegerAmount(form.amountKrw)}
                  disabled={form.activeCurrency === "VND"}
                  onChange={(event) => {
                    preserveFormattedNumberCaret(event.currentTarget);
                    handleKrwChange(event.currentTarget.value);
                  }}
                  className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold outline-none focus:border-[var(--accent)] disabled:bg-slate-100 disabled:text-slate-500"
                />
              </label>
            </div>
          </fieldset>

          <label className="block w-full min-w-0">
            <span className="mb-1 block text-xs font-semibold text-slate-600">소비일자</span>
            <input
              type="date"
              value={form.spentDate}
              onChange={(event) => setForm((prev) => ({ ...prev, spentDate: event.target.value }))}
              className="h-11 w-full min-w-0 appearance-none rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[var(--accent)]"
            />
          </label>

          <label className="block w-full min-w-0">
            <span className="mb-1 block text-xs font-semibold text-slate-600">메모</span>
            <textarea
              rows={3}
              value={form.memo}
              onChange={(event) => setForm((prev) => ({ ...prev, memo: event.target.value }))}
              className="w-full min-w-0 resize-none appearance-none rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            />
          </label>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={saving || deleting || !form.activeCurrency || !form.amountVnd || !form.amountKrw || !form.spentDate}
            onClick={() => onSave(form)}
            className="h-11 w-full rounded-md bg-[var(--accent)] text-sm font-semibold text-white disabled:bg-slate-300 disabled:text-slate-500"
          >
            {saving ? "저장 중" : "수정 저장"}
          </button>
          <button
            type="button"
            disabled={saving || deleting}
            onClick={onDelete}
            className="h-11 w-full rounded-md bg-red-50 text-sm font-semibold text-red-600 disabled:bg-slate-100 disabled:text-slate-400"
          >
            {deleting ? "삭제 중" : "항목 삭제"}
          </button>
        </div>
      </div>
    </div>
  );
}
