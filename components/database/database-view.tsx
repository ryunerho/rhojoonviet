"use client";

import { Download, FileSpreadsheet, Search, Upload } from "lucide-react";
import { useId } from "react";

import { BankMemoRulesSection } from "@/components/database/bank-memo-rules-section";
import { ThemeSelectionSection } from "@/components/settings/theme-selection-section";
import { TransactionEditSheet } from "@/components/transactions/transaction-edit-sheet";
import { LogoutButton } from "@/components/auth/logout-button";
import { useTransactionEdit } from "@/components/transactions/use-transaction-edit";
import { ActionButton } from "@/components/ui/action-button";
import { StatusMessage } from "@/components/ui/status-message";
import { formatIntegerString } from "@/lib/fx/money";
import { formatDateLabel } from "@/lib/calendar/date";
import { useAppSettings } from "@/components/settings/app-settings-provider";
import { formatCurrencyAmount } from "@/lib/fx/currency";
import { useTransactionSearch } from "@/components/database/use-transaction-search";
import { useTransactionsExcel } from "@/components/database/use-transactions-excel";

export function DatabaseView() {
  const fieldId = useId();
  const { selectedCurrency } = useAppSettings();
  // 메모 검색과 Excel 다운로드·미리보기·반영은 controller hook이 맡는다 (Task 93).
  const search = useTransactionSearch({ selectedCurrency });
  const {
    searchQuery,
    setSearchQuery,
    searchResults,
    searching,
    searchSubmitted,
    searchStatus,
    setSearchStatus,
    searchInputError,
    setSearchInputError,
    handleSearch,
    clearSearch,
    refreshSearchResults,
  } = search;
  const {
    scope,
    from,
    to,
    setFrom,
    setTo,
    rangeChanged,
    file,
    preview,
    confirmed,
    setConfirmed,
    downloading,
    previewing,
    committing,
    status,
    rangeError,
    canCommit,
    visibleFileInputError,
    resetPreview,
    handleScopeChange,
    handleFileChange,
    handleDownload,
    handlePreview,
    handleCommit,
  } = useTransactionsExcel({ selectedCurrency, onCommitted: search.refreshAfterImport });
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

  return (
    <div className="space-y-5 text-sm text-[var(--text-secondary)]"
      data-pull-refresh-draft={Boolean(file || preview || searchQuery || transactionEdit.editingTransaction || scope !== "all" || rangeChanged)}
      data-pull-refresh-busy={downloading || previewing || committing || searching || transactionEdit.saving || transactionEdit.deleting}>
      <BankMemoRulesSection />

      <ThemeSelectionSection />

      <section className="space-y-3 border-t border-[var(--border)] pt-4">
        <div>
          <label htmlFor={`${fieldId}-search`} className="block font-semibold text-[var(--foreground)]">메모 검색</label>
          <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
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
              const nextQuery = event.target.value;
              setSearchQuery(nextQuery);
              // 검색창의 x(지우기) 버튼이나 글자를 모두 지우면 이전 검색 결과를 비운다.
              if (!nextQuery) {
                clearSearch();
                return;
              }
              setSearchInputError(false);
              setSearchStatus({ type: "idle", message: "" });
            }}
            className="h-11 min-w-0 appearance-none rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--foreground)] placeholder:text-[var(--text-muted)] outline-none transition focus:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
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
          <p role="status" aria-atomic="true" className="rounded-md bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-muted)]">
            검색 중입니다.
          </p>
        )}

        {searchSubmitted && !searching && searchResults.length === 0 && !searchStatus.message && (
          <p role="status" aria-atomic="true" className="rounded-md bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-muted)]">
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
                className="block w-full rounded-md border border-[var(--border)] bg-[var(--surface)] p-3 text-left transition hover:border-[var(--accent)] hover:bg-[var(--surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <div className="mb-2 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--foreground)]">{formatDateLabel(transaction.spentDate)}</p>
                    <p className="mt-0.5 text-xs font-medium text-[var(--text-muted)]">{transaction.category}</p>
                  </div>
                  <div className="shrink-0 text-right text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
                    <p>{formatCurrencyAmount(transaction.inputAmount ?? transaction.amountVnd, transaction.inputCurrency)}</p>
                    <p className="mt-0.5">{formatIntegerString(transaction.amountKrw)} KRW</p>
                  </div>
                </div>
                <p className="break-words rounded-md bg-[var(--surface-subtle)] px-2 py-2 text-xs leading-5 text-[var(--text-secondary)]">
                  {transaction.memo}
                </p>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3 border-t border-[var(--border)] pt-4">
        <div className="flex items-center gap-2 text-[var(--foreground)]">
          <FileSpreadsheet className="h-4 w-4 text-[var(--accent-strong)]" />
          <h2 className="text-base font-semibold">거래 기록 관리</h2>
        </div>

        <div className="grid grid-cols-2 rounded-md bg-[var(--surface-subtle)] p-1">
          <button
            type="button"
            aria-pressed={scope === "all"}
            onClick={() => handleScopeChange("all")}
            className={[
              "h-11 rounded-md text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
              scope === "all" ? "bg-[var(--surface)] text-[var(--foreground)] shadow-sm" : "text-[var(--text-muted)] hover:text-[var(--foreground)]",
            ].join(" ")}
          >
            전체 기간
          </button>
          <button
            type="button"
            aria-pressed={scope === "range"}
            onClick={() => handleScopeChange("range")}
            className={[
              "h-11 rounded-md text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
              scope === "range" ? "bg-[var(--surface)] text-[var(--foreground)] shadow-sm" : "text-[var(--text-muted)] hover:text-[var(--foreground)]",
            ].join(" ")}
          >
            특정 기간
          </button>
        </div>

        {scope === "range" && (
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
            <label className="block min-w-0">
              <span className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">시작일</span>
              <input
                type="date"
                value={from}
                aria-invalid={Boolean(rangeError)}
                aria-describedby={rangeError ? `${fieldId}-range-error` : undefined}
                onChange={(event) => {
                  setFrom(event.target.value);
                  resetPreview();
                }}
                className="h-11 w-full min-w-0 appearance-none rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-sm text-[var(--foreground)] outline-none transition focus:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              />
            </label>
            <label className="block min-w-0">
              <span className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">종료일</span>
              <input
                type="date"
                value={to}
                aria-invalid={Boolean(rangeError)}
                aria-describedby={rangeError ? `${fieldId}-range-error` : undefined}
                onChange={(event) => {
                  setTo(event.target.value);
                  resetPreview();
                }}
                className="h-11 w-full min-w-0 appearance-none rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-sm text-[var(--foreground)] outline-none transition focus:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              />
            </label>
          </div>
        )}

        {rangeError && <p id={`${fieldId}-range-error`} className="text-xs font-semibold text-[var(--danger-fg)]">{rangeError}</p>}
      </section>

      <section className="space-y-3 border-t border-[var(--border)] pt-4">
        <div>
          <p className="font-semibold text-[var(--foreground)]">Excel 다운로드</p>
          <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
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

      <section className="space-y-3 border-t border-[var(--border)] pt-4">
        <div>
          <p className="font-semibold text-[var(--foreground)]">Excel 업로드</p>
          <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
            업로드 직후에는 기존 거래 기록을 변경하지 않습니다. 미리보기 후 선택 기간의 {selectedCurrency} 내역만 교체합니다.
          </p>
        </div>

        <label className="block">
          <span id={`${fieldId}-file-label`} className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">Excel 파일</span>
          <input
            type="file"
            aria-labelledby={`${fieldId}-file-label`}
            aria-invalid={visibleFileInputError}
            aria-describedby={`${fieldId}-file-hint${visibleFileInputError ? ` ${fieldId}-file-error` : ""}`}
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(event) => handleFileChange(event.target.files?.[0] ?? null)}
            className="block w-full rounded-md text-sm text-[var(--text-secondary)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] file:mr-3 file:h-11 file:rounded-md file:border-0 file:bg-[var(--surface-subtle)] file:px-3 file:text-sm file:font-semibold file:text-[var(--foreground)]"
          />
          <span id={`${fieldId}-file-hint`} className="mt-1 block text-xs text-[var(--text-muted)]">최대 2MB, 5,000행까지 업로드할 수 있습니다.</span>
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
        <section className="space-y-3 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-[var(--foreground)]">업로드 미리보기</p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {preview.scope === "all" ? `${preview.currency} 전체 기간 교체` : `${preview.from} ~ ${preview.to} · ${preview.currency} 교체`}
              </p>
            </div>
            <span
              className={[
                "rounded-md px-2 py-1 text-xs font-semibold",
                preview.canCommit ? "bg-[var(--success-bg)] text-[var(--success-fg)]" : "bg-[var(--warning-bg)] text-[var(--warning-fg)]",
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
              저장소 연결이 설정되지 않아 내역을 교체할 수 없습니다.
            </StatusMessage>
          )}

          {preview.supabaseConfigured && !preview.commitAuthorizationConfigured && (
            <StatusMessage tone="error" size="xs">
              보안 설정이 완료되지 않아 미리보기 내역을 교체할 수 없습니다.
            </StatusMessage>
          )}

          {preview.errors.length > 0 && (
            <div className="max-h-44 space-y-2 overflow-y-auto rounded-md border border-[var(--border)] bg-[var(--surface)] p-2">
              {preview.errors.map((error, index) => (
                <p key={`${error.row ?? "global"}-${error.column ?? "file"}-${index}`} className="text-xs leading-5 text-[var(--danger-fg)]">
                  {error.row ? `${error.row}행` : "파일"} {error.column ? `(${error.column})` : ""}: {error.message}
                </p>
              ))}
            </div>
          )}

          <label className="flex min-h-11 items-start gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] p-3 text-xs font-semibold leading-5 text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={!preview.canCommit}
              onChange={(event) => setConfirmed(event.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            />
            <span>
              미리보기 내용을 확인했으며, 선택한 통화 {selectedCurrency}의 범위 내 기존 거래 기록만 Excel 내역으로 교체합니다.
            </span>
          </label>

          <ActionButton
            type="button"
            onClick={handleCommit}
            disabled={!canCommit}
            variant="dark"
          >
            {committing ? "교체 중" : "선택 기간 내역 교체"}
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

      <section className="space-y-3 border-t border-[var(--border)] pt-4">
        <div>
          <p className="font-semibold text-[var(--foreground)]">접근 제어</p>
          <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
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
    <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
      <p className="text-[var(--text-muted)]">{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--foreground)]">{value.toLocaleString("en-US")}</p>
    </div>
  );
}
