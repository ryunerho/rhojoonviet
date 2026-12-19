"use client";

import { useEffect, useMemo, useState } from "react";

import { TransactionDetailAmount } from "@/components/transactions/transaction-detail-amount";
import { TransactionEditSheet } from "@/components/transactions/transaction-edit-sheet";
import { saveCompletePopupProps, TransactionSaveCompletePopup } from "@/components/transactions/transaction-save-complete-popup";
import { useTransactionEdit } from "@/components/transactions/use-transaction-edit";
import { useMonthlyTransactions, type MonthlyTransactionsErrorKind } from "@/components/transactions/use-monthly-transactions";
import { useAppSettings } from "@/components/settings/app-settings-provider";
import { CurrencyToggle } from "@/components/ui/currency-toggle";
import { MonthNav } from "@/components/ui/month-nav";
import { StatusMessage } from "@/components/ui/status-message";
import {
  buildPieChartAriaLabel,
  CATEGORY_BADGE_TEXT_COLOR,
  CATEGORY_PIE_LABEL_COLORS,
} from "@/lib/analytics/chart-colors";
import {
  computePieLabelPositions,
  PIE_CENTER_X,
  PIE_CENTER_Y,
  PIE_CHART_HEIGHT,
  PIE_CHART_WIDTH,
  PIE_DONUT_CIRCUMFERENCE,
  PIE_DONUT_RADIUS,
  PIE_DONUT_STROKE_WIDTH,
} from "@/lib/analytics/pie-labels";
import {
  filterTransactionsByCategory,
  summarizeByCategory,
} from "@/lib/analytics/summary";
import { sumDisplayCurrencyAmounts } from "@/lib/transactions/display-amount";
import {
  formatAnalyticsAverageLine,
  getAnalyticsElapsedDays,
  getDailyAverage,
} from "@/lib/analytics/comparison";
import { sumTransactions } from "@/lib/calendar/transactions";
import { formatDateLabel, getCurrentMonthValue, getTodayDateValue, toDateValue } from "@/lib/calendar/date";
import type { CurrencyCode } from "@/lib/fx/currency";
import { formatCurrencyAmount } from "@/lib/fx/currency";
import type { CategorySummary } from "@/types/analytics";
import type { SpendingCategory } from "@/types/transactions";

// 수정·삭제 실패 문구는 이만큼 보여 준 뒤 지운다.
const EDIT_MESSAGE_CLEAR_MS = 3_000;
// 일평균 소비에서 빼는 카테고리.
const DAILY_AVERAGE_EXCLUDED_CATEGORY: SpendingCategory = "주거";

export function AnalyticsView() {
  const { selectedCurrency, selectedCurrencyVersion, ratesToKrw } = useAppSettings();
  const [month, setMonth] = useState(getCurrentMonthValue);
  const [currencySelection, setCurrencySelection] = useState<{ version: number; currency: CurrencyCode } | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<SpendingCategory | null>(null);
  const [editMessage, setEditMessage] = useState("");
  // 수정·삭제 완료 팝업. 달력과 같은 팝업을 쓴다.
  const [completeAction, setCompleteAction] = useState<"updated" | "deleted" | null>(null);
  const range = getAnalyticsMonthRange(month);
  const query = useMonthlyTransactions({
    errorMessage: "분석 데이터를 불러오지 못했습니다.",
    url: `/api/transactions/analytics?from=${range.from}&to=${range.to}`,
    requestTimeoutMs: 15_000,
    retainPreviousData: true,
  });
  const transactionEdit = useTransactionEdit({
    onMessage: setEditMessage,
    onSaved: async ({ next }) => {
      // 삭제와 같이 수정 완료도 팝업을 먼저 띄우고 내역을 다시 불러온다.
      setCompleteAction("updated");
      setSelectedCategory(next.category);
      const nextMonth = next.spentDate.slice(0, 7);

      if (nextMonth !== month) {
        setMonth(nextMonth);
      } else {
        await query.reload();
      }
    },
    onDeleted: async () => {
      // 달력과 같이 삭제 완료는 팝업으로 먼저 알리고 내역을 다시 불러온다.
      setCompleteAction("deleted");
      await query.reload();
    },
  });

  const { loading, supabaseConfigured, transactions } = query;
  const pending = loading || query.refreshing;
  const hasDisplayData = query.hasData && supabaseConfigured && query.errorKind !== "unauthorized";
  const showingPrevious = hasDisplayData && (pending || Boolean(query.error));
  const unavailableConfiguration = query.hasData && !supabaseConfigured && !query.error;
  const canEdit = hasDisplayData && !pending && !query.error;

  const currency = currencySelection && currencySelection.version === selectedCurrencyVersion
    ? currencySelection.currency
    : selectedCurrency;
  const summaries = useMemo(
    () => summarizeByCategory(transactions, currency, ratesToKrw),
    [currency, ratesToKrw, transactions],
  );
  const totalAmount = sumDisplayCurrencyAmounts(summaries.map((summary) => summary.amount));
  // 이번 달은 오늘까지만 지났으므로 일평균은 오늘까지의 날 수로 낸다.
  // 월세 같은 주거비는 한 번에 크게 나가 하루 소비를 왜곡하므로 일평균에서 뺀다(총 소비에는 포함).
  const elapsedDays = getAnalyticsElapsedDays(month, getTodayDateValue());
  const averageTransactions = useMemo(
    () => transactions.filter((transaction) => transaction.category !== DAILY_AVERAGE_EXCLUDED_CATEGORY),
    [transactions],
  );
  const dailyAverage = getDailyAverage(sumTransactions(averageTransactions, currency, ratesToKrw), elapsedDays, currency);
  // 표시 통화가 아닌 쪽(VND면 KRW, KRW면 설정 통화). 설정 통화가 KRW면 없음.
  const secondaryCurrency = currency === "KRW" ? (selectedCurrency === "KRW" ? null : selectedCurrency) : "KRW";
  const secondaryTotal = secondaryCurrency
    ? sumTransactions(transactions, secondaryCurrency, ratesToKrw)
    : null;
  const secondaryAverage = secondaryCurrency
    ? getDailyAverage(sumTransactions(averageTransactions, secondaryCurrency, ratesToKrw), elapsedDays, secondaryCurrency)
    : null;
  const averageLine = formatAnalyticsAverageLine(
    dailyAverage ? { amount: dailyAverage, currency } : null,
    secondaryCurrency && secondaryAverage ? { amount: secondaryAverage, currency: secondaryCurrency } : null,
  );

  useEffect(() => {
    if (!editMessage) return;
    const timer = window.setTimeout(() => setEditMessage(""), EDIT_MESSAGE_CLEAR_MS);
    return () => window.clearTimeout(timer);
  }, [editMessage]);
  const effectiveSelectedCategory = selectedCategory && summaries.some((summary) => summary.category === selectedCategory)
    ? selectedCategory
    : summaries[0]?.category ?? null;
  const selectedTransactions = useMemo(
    () => filterTransactionsByCategory(transactions, effectiveSelectedCategory),
    [effectiveSelectedCategory, transactions],
  );
  // 카테고리 상세 합계는 달력 선택 날짜 합계와 같은 방식(표시 통화 / 다른 통화, 화면 환산만).
  const selectedCategoryTotal = sumTransactions(selectedTransactions, currency, ratesToKrw);
  const selectedCategorySecondaryTotal = secondaryCurrency
    ? sumTransactions(selectedTransactions, secondaryCurrency, ratesToKrw)
    : null;

  return (
    <div className="space-y-4" aria-busy={pending} data-pull-refresh-draft={Boolean(transactionEdit.editingTransaction)} data-pull-refresh-busy={transactionEdit.saving || transactionEdit.deleting}>
      <header className="rounded-md bg-[var(--accent)] px-4 pb-4 pt-3 text-[var(--accent-fg)]">
        <MonthNav month={month} setMonth={setMonth} label="분석 조회 월" />

        <div className="flex items-baseline justify-between gap-2 text-xs text-[var(--header-secondary)]">
          <p className="shrink-0">총 소비</p>
          {hasDisplayData && averageLine && (
            <p data-analytics-comparison className="text-right tabular-nums wrap-anywhere">
              {averageLine}
            </p>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-end justify-end gap-3">
          <div className="min-w-0 flex-auto wrap-anywhere">
            <p className="break-words text-2xl font-semibold tabular-nums">
              {hasDisplayData ? formatFullAmount(totalAmount, currency) : "—"}
            </p>
            {hasDisplayData && secondaryCurrency && secondaryTotal !== null && (
              <p data-month-secondary-total className="mt-1 text-xs tabular-nums text-[var(--header-secondary)]">
                {formatFullAmount(secondaryTotal, secondaryCurrency)}
              </p>
            )}
          </div>
          <CurrencyToggle
            currency={currency}
            options={selectedCurrency === "KRW" ? ["KRW"] : [selectedCurrency, "KRW"]}
            onChange={(nextCurrency) => setCurrencySelection({ version: selectedCurrencyVersion, currency: nextCurrency })}
          />
        </div>
      </header>

      {pending && (
        <StatusMessage tone="neutral" size="xs">
          분석 데이터를 불러오는 중입니다.
        </StatusMessage>
      )}

      {(query.error || unavailableConfiguration) && (
        <div className="rounded-md bg-[var(--danger-bg)] p-3 text-xs text-[var(--danger-fg)]">
          <p role="alert" className="font-semibold leading-5">
            {unavailableConfiguration ? "분석 서비스를 사용할 수 없습니다. 잠시 후 다시 시도해 주세요." : getQueryErrorMessage(query.errorKind)}
          </p>
          {showingPrevious && <p className="mt-1 leading-5">표시된 내역은 최신 정보가 아닐 수 있습니다.</p>}
          <button
            type="button"
            disabled={pending}
            onClick={() => void query.retry()}
            className="mt-2 min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 font-semibold text-[var(--danger-fg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:opacity-50"
          >
            {pending ? "다시 조회 중" : "다시 시도"}
          </button>
        </div>
      )}

      {!query.error && !pending && editMessage && (
        <StatusMessage tone="neutral" size="xs">{editMessage}</StatusMessage>
      )}

      {hasDisplayData && <>
      <section className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-3">
        <PieChart summaries={summaries} />
      </section>

      <section className="overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface)]">
        {summaries.length === 0 ? (
          <div className="space-y-1 p-4">
            <p className="text-sm font-medium text-[var(--foreground)]">선택 기간의 소비 데이터가 없습니다.</p>
            <p className="text-xs text-[var(--text-muted)]">
              달력 탭에서 날짜를 눌러 소비를 기록하면 카테고리별 비율과 금액이 여기에 표시됩니다.
            </p>
          </div>
        ) : (
          summaries.map((summary) => (
            <button
              key={summary.category}
              type="button"
              aria-pressed={effectiveSelectedCategory === summary.category}
              onClick={() => setSelectedCategory(summary.category)}
              className={[
                "flex min-h-11 w-full items-center justify-between border-b border-[var(--border)] px-4 py-3 text-left last:border-b-0 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--focus-ring)]",
                effectiveSelectedCategory === summary.category ? "bg-[var(--surface-subtle)]" : "bg-[var(--surface)]",
              ].join(" ")}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="rounded-md px-2 py-1 text-xs font-semibold text-[#1f2933] tabular-nums"
                  style={{ backgroundColor: summary.color, color: CATEGORY_BADGE_TEXT_COLOR }}
                >
                  {Math.round(summary.percent)}%
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--foreground)]">{summary.category}</p>
                </div>
              </div>
              <p className="ml-3 shrink-0 text-sm font-semibold tabular-nums text-[var(--foreground)]">
                {formatFullAmount(summary.amount, currency)}
              </p>
            </button>
          ))
        )}
      </section>

      <section className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-3">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p className="text-sm font-semibold text-[var(--foreground)]">
            {effectiveSelectedCategory ? `${effectiveSelectedCategory} 상세` : "카테고리 선택"}
          </p>
          {selectedTransactions.length > 0 && (
            <span data-category-detail-total className="text-balance text-xs font-semibold tabular-nums wrap-anywhere text-[var(--text-secondary)]">
              {selectedTransactions.length}건 · {formatFullAmount(selectedCategoryTotal, currency)}
              {secondaryCurrency && selectedCategorySecondaryTotal !== null && ` / ${formatFullAmount(selectedCategorySecondaryTotal, secondaryCurrency)}`}
            </span>
          )}
        </div>

        {selectedTransactions.length === 0 ? (
          <div className="space-y-1 rounded-md bg-[var(--surface-subtle)] p-3">
            <p className="text-sm text-[var(--text-secondary)]">표시할 상세 소비 내역이 없습니다.</p>
            <p className="text-xs text-[var(--text-muted)]">
              달력 탭에서 소비를 기록하거나 다른 월을 선택해 보세요.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {selectedTransactions.map((transaction) => (
              <button
                key={transaction.id}
                type="button"
                disabled={!canEdit}
                onClick={() => transactionEdit.openEdit(transaction)}
                className="flex min-h-11 w-full items-center justify-between rounded-md bg-[var(--surface-subtle)] px-3 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:opacity-60"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--foreground)]">{formatDateLabel(transaction.spentDate)}</p>
                  <p className="truncate text-xs text-[var(--text-muted)]">{transaction.memo || "메모 없음"}</p>
                </div>
                <TransactionDetailAmount
                  transaction={transaction}
                  currency={currency}
                  secondaryCurrency={secondaryCurrency}
                  ratesToKrw={ratesToKrw}
                />
              </button>
            ))}
          </div>
        )}
      </section>
      </>}

      {transactionEdit.editingTransaction && hasDisplayData && transactionEdit.editingTransaction.spentDate.slice(0, 7) === month && (
        <TransactionEditSheet
          transaction={transactionEdit.editingTransaction}
          saving={transactionEdit.saving}
          deleting={transactionEdit.deleting}
          onClose={transactionEdit.closeEdit}
          onSave={transactionEdit.saveEdit}
          onDelete={transactionEdit.deleteEdit}
        />
      )}

      {completeAction && (
        <TransactionSaveCompletePopup
          // 수정 완료와 삭제 완료는 서로 다른 팝업이다. 바로 바뀌면 새로 열려 닫기 버튼에 다시 포커스를 둔다.
          key={completeAction}
          {...saveCompletePopupProps(completeAction, {
            updated: "소비 내역이 수정되었습니다.",
            deleted: "소비 내역이 삭제되었습니다.",
          })}
          onClose={() => setCompleteAction(null)}
        />
      )}
    </div>
  );
}

function getQueryErrorMessage(kind: MonthlyTransactionsErrorKind | null) {
  switch (kind) {
    case "unauthorized":
      return "로그인이 필요합니다. 다시 로그인한 뒤 분석을 조회해 주세요.";
    case "unavailable":
      return "분석 서비스를 사용할 수 없습니다. 잠시 후 다시 시도해 주세요.";
    case "timeout":
      return "응답이 늦어 조회를 중단했습니다. 다시 시도해 주세요.";
    case "network":
      return "분석 데이터에 연결하지 못했습니다. 연결 상태를 확인한 뒤 다시 시도해 주세요.";
    default:
      return "분석 데이터를 불러오지 못했습니다. 다시 시도해 주세요.";
  }
}

function PieChart({ summaries }: { summaries: CategorySummary[] }) {
  const circumference = PIE_DONUT_CIRCUMFERENCE;
  const segments = summaries.reduce<Array<CategorySummary & { dash: number; offset: number }>>((acc, summary, index) => {
    const usedDash = acc.reduce((total, segment) => total + segment.dash, 0);
    const dash = index === summaries.length - 1
      ? Math.max(circumference - usedDash, 0)
      : (summary.percent / 100) * circumference;

    return [...acc, { ...summary, dash, offset: -usedDash }];
  }, []);
  const labels = computePieLabelPositions(summaries);

  if (summaries.length === 0) {
    return (
      <div className="mx-auto grid h-48 w-48 place-items-center rounded-full border-[24px] border-[var(--surface-subtle)] text-sm font-semibold text-[var(--text-muted)]">
        데이터 없음
      </div>
    );
  }

  const ariaLabel = buildPieChartAriaLabel(summaries);

  return (
    <div className="flex justify-center">
      <div className="relative aspect-[340/280] w-full max-w-[340px]">
        <svg
          role="img"
          aria-label={ariaLabel}
          viewBox={`0 0 ${PIE_CHART_WIDTH} ${PIE_CHART_HEIGHT}`}
          className="h-full w-full"
        >
          <g transform={`rotate(-90 ${PIE_CENTER_X} ${PIE_CENTER_Y})`}>
            {segments.map((summary) => (
              <circle
                key={summary.category}
                cx={PIE_CENTER_X}
                cy={PIE_CENTER_Y}
                r={PIE_DONUT_RADIUS}
                fill="transparent"
                stroke={summary.color}
                strokeWidth={PIE_DONUT_STROKE_WIDTH}
                strokeDasharray={`${summary.dash} ${circumference}`}
                strokeDashoffset={summary.offset}
              />
            ))}
          </g>
          {labels.filter((label) => label.needsLeaderLine).map((label) => (
            <g key={`line-${label.category}`} aria-hidden="true">
              <line
                x1={label.anchorX.toFixed(1)}
                y1={label.anchorY.toFixed(1)}
                x2={label.connectorX.toFixed(1)}
                y2={label.connectorY.toFixed(1)}
                stroke={label.color}
                strokeWidth="1.5"
                strokeOpacity="0.8"
                strokeLinecap="round"
              />
              <circle
                cx={label.anchorX.toFixed(1)}
                cy={label.anchorY.toFixed(1)}
                r="2.5"
                fill={label.color}
                stroke="var(--surface)"
                strokeWidth="1"
              />
            </g>
          ))}
        </svg>
        {labels.map((summary) => (
          <span
            key={summary.category}
            aria-hidden="true"
            className={[
              "pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-[var(--surface)]/95 px-2 py-0.5 text-center text-[11px] font-semibold leading-tight tabular-nums shadow-sm",
              CATEGORY_PIE_LABEL_COLORS[summary.category].className,
            ].join(" ")}
            style={{
              border: `1px solid ${summary.color}`,
              left: `${summary.leftPercent}%`,
              top: `${summary.topPercent}%`,
            }}
          >
            {summary.category} {summary.percent.toFixed(1)}%
          </span>
        ))}
      </div>
    </div>
  );
}

function formatFullAmount(value: string, currency: CurrencyCode) {
  return formatCurrencyAmount(value, currency);
}

function getAnalyticsMonthRange(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const start = new Date(year, monthNumber - 1, 1);
  const end = new Date(year, monthNumber, 0);

  return {
    from: toDateValue(start),
    to: toDateValue(end),
  };
}
