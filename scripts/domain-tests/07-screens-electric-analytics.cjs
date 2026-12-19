/* eslint-disable @typescript-eslint/no-require-imports */

const {
  assert,
  fs,
  path,
  vm,
  rootDir,
  test,
  requireProject,
  compileApiRequestIn,
  monthlyTransaction,
  renderAnalyticsForQuery,
  createQuickRegisterHarness,
  quickNotification,
  runTranspiledInContext,
} = require("./harness.cjs");

test("Task 68: the electric tab saves with the provider's fresh rate and refreshes today on resume", () => {
  const view = ["components/electric/electric-view.tsx", "components/electric/electric-rate-form.tsx", "components/electric/electric-reading-form.tsx", "components/electric/electric-month-summary.tsx", "components/electric/electric-reading-history.tsx", "components/electric/electric-meter-format.ts"].map((file) => fs.readFileSync(path.join(rootDir, file), "utf8")).join("\n");
  assert.doesNotMatch(view, /apiExchangeRateProvider|getVndKrwRate|setQuote/, "no rate fetched once at mount");
  assert.match(view, /useEffect\(\(\) => \{\s*refreshRatesOnOpen\(\);\s*\}, \[refreshRatesOnOpen\]\);/, "showing the tab refreshes rates");
  assert.match(view, /const canSave = Boolean\(readingDate && meterValue && hasVndRate && /);
  // 저장 직전 환율로 저장하는지는 controller hook 동작 테스트(Task 92)가 확인한다.
  assert.match(view, /useElectricMutations\(\{\s*electricQuery,\s*ratesForSaving,/);
  assert.match(view, /const \[todayValue, setTodayValue\] = useState\(\(\) => getTodayDateValue\(\)\);/);
  assert.match(view, /setReadingDate\(\(current\) => current === todayValue \? nextToday : current\);/, "only an untouched default date moves to the new today");
  assert.match(view, /hiddenFor >= RESUME_RELOAD_AFTER_MS\) \{\s*void reloadReadings\(\);/);
  assert.match(view, /readingDate !== todayValue\)\}/);
  assert.match(view, /\{selectedCurrency\} \/ kWh<\/span>/);
  assert.doesNotMatch(view, /\/ kW</);
  assert.match(view, /\{formatDateLabel\(reading\.readingDate\)\}/);
});

test("Task 69: the selected day shows its count and total, done messages fade, and search results show labeled dates", () => {
  const calendar = ["components/calendar/calendar-view.tsx", "components/calendar/calendar-bank-notification-list.tsx", "components/calendar/calendar-month-grid.tsx", "components/calendar/calendar-day-detail.tsx", "components/calendar/use-calendar-day-gestures.ts", "components/calendar/calendar-format.ts"].map((file) => fs.readFileSync(path.join(rootDir, file), "utf8")).join("\n");
  assert.match(calendar, /const selectedTotal = sumTransactions\(selectedTransactions, currency, ratesToKrw\);/, "the day total uses the header's display currency");
  assert.match(calendar, /data-selected-day-total[^>]*>\s*\{selectedTransactions\.length\}건 · \{formatFullAmount\(selectedTotal, currency\)\}/);
  assert.match(calendar, /\) : selectedTransactions\.length > 0 && \(/, "no total for an empty day");
  assert.match(calendar, /const EDIT_MESSAGE_CLEAR_MS = 3_000;/);
  assert.match(calendar, /if \(!editMessage\) return;\s*const timer = window\.setTimeout\(\(\) => setEditMessage\(""\), EDIT_MESSAGE_CLEAR_MS\);\s*return \(\) => window\.clearTimeout\(timer\);/);
  assert.match(calendar, /const message = query\.error \|\| editMessage;/, "load errors are not cleared by the timer");

  const database = fs.readFileSync(path.join(rootDir, "components/database/database-view.tsx"), "utf8");
  assert.match(database, /\{formatDateLabel\(transaction\.spentDate\)\}/);
  assert.doesNotMatch(database, /\{transaction\.spentDate\}/);

  const { formatDateLabel } = requireProject("lib/calendar/date.ts");
  const now = new Date(2026, 10, 4);
  assert.equal(formatDateLabel("2026-11-04", now), "11월 4일 (수)");
  assert.equal(formatDateLabel("2025-12-31", now), "2025년 12월 31일 (수)", "other years keep the year");
});

test("Task 70: analytics compares with the same period last month and shows a daily average", () => {
  const { getAnalyticsElapsedDays, getDailyAverage } = requireProject("lib/analytics/comparison.ts");
  const { sumTransactions } = requireProject("lib/calendar/transactions.ts");

  // Task 73에서 지난달 비교를 없애고 일평균 날 수만 남겼다.
  assert.equal(getAnalyticsElapsedDays("2026-11", "2026-11-04"), 4, "current month: days so far");
  assert.equal(getAnalyticsElapsedDays("2026-10", "2026-11-04"), 31, "past month: whole month");
  assert.equal(getAnalyticsElapsedDays("2026-02", "2026-11-04"), 28);
  assert.equal(getAnalyticsElapsedDays("2024-02", "2026-11-04"), 29, "leap year");
  assert.equal(getAnalyticsElapsedDays("2027-01", "2026-11-04"), 0, "future month: no average");
  assert.equal(getAnalyticsElapsedDays("2027-01", "2027-01-31"), 31);

  const tx = (spentDate, amountVnd, amountKrw) => ({ id: spentDate, spentDate, category: "식비", memo: "", amountVnd, amountKrw, vndToKrw: "0.055", inputCurrency: "VND", inputAmount: amountVnd });
  const month = [tx("2026-10-01", "100000", "5500"), tx("2026-10-04", "50000", "2750")];
  assert.equal(sumTransactions(month, "VND"), "150000");
  assert.equal(sumTransactions(month, "KRW"), "8250", "KRW uses each saved amount_krw");

  assert.equal(getDailyAverage("100000", 3, "VND"), "33333");
  assert.equal(getDailyAverage("200000", 3, "VND"), "66667", "VND rounds to whole dong");
  assert.equal(getDailyAverage("10", 3, "USD"), "3.33");
  assert.equal(getDailyAverage("20", 3, "USD"), "6.67");
  assert.equal(getDailyAverage("0", 4, "VND"), "0");
  assert.equal(getDailyAverage("100", 0, "VND"), null);

  const view = fs.readFileSync(path.join(rootDir, "components/analytics/analytics-view.tsx"), "utf8");
  assert.match(view, /const elapsedDays = getAnalyticsElapsedDays\(month, getTodayDateValue\(\)\);/);
  assert.doesNotMatch(view, /previousQuery|getChangePercent/, "Task 73 removed the last-month comparison and its extra request");
  assert.match(view, /\{hasDisplayData && averageLine && \(/);
  assert.match(view, /\{formatDateLabel\(transaction\.spentDate\)\}/);
  assert.match(view, /window\.setTimeout\(\(\) => setEditMessage\(""\), EDIT_MESSAGE_CLEAR_MS\)/);
  assert.match(view, /<PieChart summaries=\{summaries\} \/>/, "chart is unchanged");
});

test("Task 71: the rate refresh button is a 44px target and error pages are Korean screens without error details", () => {
  const calculator = fs.readFileSync(path.join(rootDir, "components/forms/exchange-calculator.tsx"), "utf8");
  assert.match(calculator, /aria-label="환율 새로고침"\s*className="relative grid h-7 w-7 shrink-0 place-items-center[^"]*before:-inset-2/, "Task 74: same height as the status badge, with a 44px touch area");
  assert.doesNotMatch(calculator, /h-\[29px\]|h-\[13px\]/);

  const screen = fs.readFileSync(path.join(rootDir, "components/layout/error-screen.tsx"), "utf8");
  assert.match(screen, /max-w-\[402px\]/, "same mobile width as the app");
  for (const file of ["app/error.tsx", "app/global-error.tsx"]) {
    const source = fs.readFileSync(path.join(rootDir, file), "utf8");
    assert.match(source, /^"use client";/, `${file} is a client error boundary`);
    assert.match(source, /\{ error, retry \}: \{ error: unknown; retry: \(\) => void \}/, `${file} uses the Next 16 retry prop`);
    assert.match(source, /onClick=\{\(\) => retry\(\)\}[^>]*>\s*다시 시도/);
    assert.match(source, /<Link href="\/"[^>]*>\s*처음으로/);
    assert.doesNotMatch(source, /error\.(message|stack|digest)|\{error\}/, `${file} never shows error details`);
  }
  assert.match(fs.readFileSync(path.join(rootDir, "app/global-error.tsx"), "utf8"), /<html lang="ko">\s*<body>/);
  const notFound = fs.readFileSync(path.join(rootDir, "app/not-found.tsx"), "utf8");
  assert.match(notFound, /없는 화면입니다/);
  assert.match(notFound, /<Link href="\/"/);
});

test("Task 72: day totals and analytics averages show both currencies, and deleting shows a popup", () => {
  const analytics = fs.readFileSync(path.join(rootDir, "components/analytics/analytics-view.tsx"), "utf8");
  assert.match(analytics, /const secondaryCurrency = currency === "KRW" \? \(selectedCurrency === "KRW" \? null : selectedCurrency\) : "KRW";/);
  assert.match(analytics, /getDailyAverage\(sumTransactions\(averageTransactions, secondaryCurrency, ratesToKrw\), elapsedDays, secondaryCurrency\)/);
  assert.match(analytics, /\{hasDisplayData && averageLine && \(/);
  assert.doesNotMatch(analytics, /일평균 · 주거비 제외/);

  const calendar = ["components/calendar/calendar-view.tsx", "components/calendar/calendar-bank-notification-list.tsx", "components/calendar/calendar-month-grid.tsx", "components/calendar/calendar-day-detail.tsx", "components/calendar/use-calendar-day-gestures.ts", "components/calendar/calendar-format.ts"].map((file) => fs.readFileSync(path.join(rootDir, file), "utf8")).join("\n");
  assert.match(calendar, /const secondaryCurrency = currency === "KRW" \? \(selectedCurrency === "KRW" \? null : selectedCurrency\) : "KRW";/);
  assert.match(calendar, /sumTransactions\(selectedTransactions, secondaryCurrency, ratesToKrw\)/);
  assert.match(calendar, /` \/ \$\{formatFullAmount\(selectedSecondaryTotal, secondaryCurrency\)\}`/);
  assert.match(calendar, /onDeleted: async \(\) => \{[\s\S]*?setSaveCompleteAction\("deleted"\);\s*await query\.reload\(\);/, "popup first, then reload");
  assert.doesNotMatch(calendar, /setEditMessage\("삭제 완료"\)/);
  // 제목·아이콘·색은 팝업 파일의 saveCompletePopupProps 한 곳에서 정한다.
  assert.match(calendar, /\{\.\.\.saveCompletePopupProps\(saveCompleteAction, \{\s*saved: "소비 내역이 기록되었습니다\.",\s*updated: "소비 내역이 수정되었습니다\.",\s*deleted: "소비 내역이 삭제되었습니다\.",\s*\}\)\}/);
  assert.doesNotMatch(calendar, /saveCompleteAction === "deleted" \?/);

  const popup = fs.readFileSync(path.join(rootDir, "components/transactions/transaction-save-complete-popup.tsx"), "utf8");
  assert.match(popup, /icon: Icon = Check,/, "save and update keep the check icon");
  assert.match(popup, /<Icon aria-hidden="true"/);
  assert.match(popup, /if \(action === "deleted"\) return \{ title: "삭제 완료", description, icon: Trash2, tone: "danger" as const \};/);
  assert.match(popup, /return \{ title: action === "updated" \? "수정 완료" : "저장 완료", description \};/);
  // 실제로 실행해 세 경우의 팝업 값을 확인한다.
  const context = vm.createContext({ exports: {}, require: (request) => {
    if (request === "lucide-react") return { Check: "Check", Trash2: "Trash2", X: "X" };
    if (request === "react") return { useEffect: () => {}, useRef: () => ({ current: null }) };
    if (request === "react/jsx-runtime") return require(request);
    throw new Error(`Unexpected popup import: ${request}`);
  } });
  runTranspiledInContext("components/transactions/transaction-save-complete-popup.tsx", context, { jsx: true });
  const descriptions = { saved: "기록", updated: "수정", deleted: "삭제" };
  assert.deepEqual({ ...context.exports.saveCompletePopupProps("saved", descriptions) }, { title: "저장 완료", description: "기록" });
  assert.deepEqual({ ...context.exports.saveCompletePopupProps("updated", descriptions) }, { title: "수정 완료", description: "수정" });
  assert.deepEqual({ ...context.exports.saveCompletePopupProps("deleted", descriptions) }, { title: "삭제 완료", description: "삭제", icon: "Trash2", tone: "danger" });
});

test("Task 72: analytics and electric deletes also confirm with the delete popup", () => {
  const analytics = fs.readFileSync(path.join(rootDir, "components/analytics/analytics-view.tsx"), "utf8");
  assert.match(analytics, /onDeleted: async \(\) => \{[\s\S]*?setCompleteAction\("deleted"\);\s*await query\.reload\(\);/);
  assert.doesNotMatch(analytics, /setEditMessage\("삭제 완료"\)/);
  // 수정·삭제 완료 팝업은 같은 helper로 제목·휴지통 아이콘·붉은 색을 정하고, 종류가 바뀌면 새로 연다(key).
  assert.match(analytics, /\{completeAction && \(\s*<TransactionSaveCompletePopup[\s\S]*?key=\{completeAction\}\s*\{\.\.\.saveCompletePopupProps\(completeAction, \{\s*updated: "소비 내역이 수정되었습니다\.",\s*deleted: "소비 내역이 삭제되었습니다\.",\s*\}\)\}\s*onClose=\{\(\) => setCompleteAction\(null\)\}/);

  const electric = ["components/electric/electric-view.tsx", "components/electric/electric-rate-form.tsx", "components/electric/electric-reading-form.tsx", "components/electric/electric-month-summary.tsx", "components/electric/electric-reading-history.tsx", "components/electric/electric-meter-format.ts"].map((file) => fs.readFileSync(path.join(rootDir, file), "utf8")).join("\n");
  // 삭제 성공 → "deleted" 완료 팝업(위쪽 문구 아님)은 controller hook 동작 테스트(Task 92)가 확인한다.
  assert.doesNotMatch(electric, /message: "삭제 완료"/);
  assert.match(electric, /\{\.\.\.saveCompletePopupProps\(saveCompleteAction, \{\s*saved: "계량기 수치가 기록되었습니다\.",\s*updated: "계량기 수치가 수정되었습니다\.",\s*deleted: "계량기 기록이 삭제되었습니다\.",\s*\}\)\}/);
  assert.doesNotMatch(electric, /saveCompleteAction === "deleted" \?/);
});

test("Task 73: red delete icon, no delete warning copy, month and category totals in two currencies, full daily averages", () => {
  const popup = fs.readFileSync(path.join(rootDir, "components/transactions/transaction-save-complete-popup.tsx"), "utf8");
  assert.match(popup, /tone = "default",/, "save and update keep the accent icon");
  assert.match(popup, /tone === "danger"\s*\?\s*"bg-\[var\(--danger-bg\)\] text-\[var\(--danger-fg\)\]"\s*:\s*"bg-\[var\(--accent-soft\)\] text-\[var\(--accent-strong\)\]"/);

  const dialog = fs.readFileSync(path.join(rootDir, "components/ui/confirm-dialog.tsx"), "utf8");
  assert.match(dialog, /description\?: string;/);
  assert.match(dialog, /\{description && <p id=\{descriptionId\}/);
  // 오버레이·카드 겉모양은 ModalCard가 그리고, 설명이 없으면 대상 목록을 설명으로 읽는다.
  assert.match(dialog, /<ModalCard\s+dialogRef=\{dialogRef\}\s+role="alertdialog"\s+labelledBy=\{titleId\}\s+describedBy=\{description \? descriptionId : detailsId\}\s+ringClassName="ring-1 ring-\[var\(--border\)\]"/);
  const modalCard = fs.readFileSync(path.join(rootDir, "components/ui/modal-card.tsx"), "utf8");
  assert.match(modalCard, /<div data-app-overlay className="absolute inset-0 z-50 grid place-items-center bg-\[var\(--overlay\)\] px-6">/);
  assert.match(modalCard, /role=\{role\}\s+aria-modal="true"\s+aria-labelledby=\{labelledBy\}\s+aria-describedby=\{describedBy\}/);
  assert.match(modalCard, /className=\{`max-h-\[90%\] w-full overflow-y-auto rounded-3xl bg-\[var\(--surface-elevated\)\] p-5 text-\[var\(--foreground\)\] shadow-2xl\$\{ringClassName \? ` \$\{ringClassName\}` : ""\}`\}/);
  for (const file of ["components/ui/confirm-dialog.tsx", "components/ui/notice-dialog.tsx", "components/electric/electric-replacement-dialog.tsx", "components/forms/account-balance-card.tsx"]) {
    const source = fs.readFileSync(path.join(rootDir, file), "utf8");
    assert.match(source, /<ModalCard\b/, file);
    assert.doesNotMatch(source, /data-app-overlay/, file);
  }
  const editSheet = fs.readFileSync(path.join(rootDir, "components/transactions/transaction-edit-sheet.tsx"), "utf8");
  const electric = ["components/electric/electric-view.tsx", "components/electric/electric-rate-form.tsx", "components/electric/electric-reading-form.tsx", "components/electric/electric-month-summary.tsx", "components/electric/electric-reading-history.tsx", "components/electric/electric-meter-format.ts"].map((file) => fs.readFileSync(path.join(rootDir, file), "utf8")).join("\n");
  assert.doesNotMatch(editSheet, /삭제하면 되돌릴 수 없습니다/);
  assert.doesNotMatch(electric, /삭제하면 되돌릴 수 없고/);
  assert.match(editSheet, /<ConfirmDialog\s*title="이 소비 내역을 삭제할까요\?"\s*details=/);
  assert.match(electric, /<ConfirmDialog\s*title="이 계량기 기록을 삭제할까요\?"\s*details=/);

  const { formatAnalyticsAverageLine } = requireProject("lib/analytics/comparison.ts");
  assert.equal(formatAnalyticsAverageLine({ amount: "1007333", currency: "VND" }, { amount: "52333", currency: "KRW" }), "1,007,333 VND / 52,333 KRW");
  assert.equal(formatAnalyticsAverageLine({ amount: "52333", currency: "KRW" }, { amount: "1007333", currency: "VND" }), "52,333 KRW / 1,007,333 VND", "KRW first when KRW is selected");
  assert.equal(formatAnalyticsAverageLine({ amount: "52333", currency: "KRW" }, null), "52,333 KRW", "KRW-only setting");
  assert.equal(formatAnalyticsAverageLine({ amount: "3.33", currency: "USD" }, { amount: "4500", currency: "KRW" }), "3.33 USD / 4,500 KRW");
  assert.equal(formatAnalyticsAverageLine(null, null), "", "future month");
  assert.doesNotMatch(formatAnalyticsAverageLine({ amount: "1007333", currency: "VND" }, { amount: "52333", currency: "KRW" }), /%|k /);

  const calendar = fs.readFileSync(path.join(rootDir, "components/calendar/calendar-view.tsx"), "utf8");
  assert.match(calendar, /const monthSecondaryTotal = secondaryCurrency\s*\? sumTransactions\(transactions, secondaryCurrency, ratesToKrw\)\s*: null;/);
  assert.match(calendar, /\{formatFullAmount\(monthTotal, currency\)\}\s*<\/p>\s*\{secondaryCurrency && monthSecondaryTotal !== null && \(\s*<p data-month-secondary-total className="mt-1 text-xs tabular-nums text-\[var\(--header-secondary\)\]">\s*\{formatFullAmount\(monthSecondaryTotal, secondaryCurrency\)\}/, "secondary currency, right under the month total");
  const analytics = fs.readFileSync(path.join(rootDir, "components/analytics/analytics-view.tsx"), "utf8");
  assert.match(analytics, /data-month-secondary-total/);
  assert.match(analytics, /const selectedCategoryTotal = sumTransactions\(selectedTransactions, currency, ratesToKrw\);/);
  assert.match(analytics, /data-category-detail-total[^>]*wrap-anywhere/);

  const base = { loading: false, refreshing: false, hasData: true, supabaseConfigured: true, error: "", errorKind: null, retry: () => {} };
  const tx = (id, amountVnd, amountKrw) => ({ ...monthlyTransaction, id, category: "식비", amountVnd, amountKrw, inputCurrency: "VND", inputAmount: amountVnd });
  const view = renderAnalyticsForQuery({ ...base, transactions: [tx("a", "50000", "2600"), tx("b", "34000", "1785")] });
  const detail = view.nodes.find((node) => node.props && node.props["data-category-detail-total"]);
  assert.ok(detail, "category detail shows a total");
  const flat = [detail.props.children].flat(Infinity).filter((part) => typeof part === "string" || typeof part === "number").join("");
  assert.equal(flat, "2건 · 84,000 VND / 4,385 KRW");
});

test("Task 74: daily average leaves out housing, and the rate status label sits centered beside a badge-height refresh button", () => {
  const base = { loading: false, refreshing: false, hasData: true, supabaseConfigured: true, error: "", errorKind: null, retry: () => {} };
  const tx = (id, category, amountVnd, amountKrw) => ({ ...monthlyTransaction, id, category, amountVnd, amountKrw, inputCurrency: "VND", inputAmount: amountVnd });
  // 분석 월은 2026-10(지나간 달, 31일). 식비 3,100,000 + 주거 31,000,000 → 일평균은 식비만 100,000.
  const view = renderAnalyticsForQuery({ ...base, transactions: [tx("food", "식비", "3100000", "161200"), tx("rent", "주거", "31000000", "1612000")] });
  const line = view.nodes.find((node) => node.props && node.props["data-analytics-comparison"]);
  assert.ok(line);
  assert.equal([line.props.children].flat().join(""), "100,000 VND / 5,200 KRW", "housing is excluded from both currencies");
  assert.match(view.text, /34,100,000 VND/, "month total still includes housing");
  const secondaryTotal = view.nodes.find((node) => node.props?.["data-month-secondary-total"]);
  assert.equal(secondaryTotal.props.children, "1,773,200 KRW", "보조 월 합계도 주거비를 포함해야 합니다");
  assert.match(view.text, /총 소비 100,000 VND \/ 5,200 KRW 34,100,000 VND 1,773,200 KRW/);
  assert.doesNotMatch(view.text, /일평균|주거비 제외/);
  const header = view.nodes.find((node) => node.type === "header");
  const [, labelRow, amountRow] = header.props.children;
  assert.equal(labelRow.props.children[0].props.children, "총 소비");
  assert.equal(labelRow.props.children[1], line);
  assert.match(line.props.className, /text-right/);
  assert.equal(amountRow.props.children[1].type, "CurrencyToggle");
  const onlyRent = renderAnalyticsForQuery({ ...base, transactions: [tx("rent", "주거", "31000000", "1612000")] });
  const rentLine = onlyRent.nodes.find((node) => node.props && node.props["data-analytics-comparison"]);
  assert.equal([rentLine.props.children].flat().join(""), "0 VND / 0 KRW");

  const analytics = fs.readFileSync(path.join(rootDir, "components/analytics/analytics-view.tsx"), "utf8");
  assert.match(analytics, /const DAILY_AVERAGE_EXCLUDED_CATEGORY: SpendingCategory = "주거";/);
  assert.match(analytics, /getDailyAverage\(sumTransactions\(averageTransactions, currency, ratesToKrw\), elapsedDays, currency\)/);

  const calculator = fs.readFileSync(path.join(rootDir, "components/forms/exchange-calculator.tsx"), "utf8");
  assert.match(calculator, /<div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-\[var\(--border\)\] bg-\[var\(--accent-soft\)\] px-3 py-3">/, "label block is vertically centered and wraps cleanly at 200% text scale");
  assert.match(calculator, /<span className="whitespace-nowrap text-lg font-semibold text-\[var\(--accent-strong\)\]">환율 상태<\/span>\s*<button/, "label and button on one row; text-lg line height 28px");
  assert.match(calculator, /<RefreshCw\s*aria-hidden="true"\s*className=\{refreshingRates \? "h-4 w-4 animate-spin/);
  assert.match(calculator, /shrink-0 whitespace-nowrap rounded-md px-2 py-1 text-center/, "status badge uses semantic tokens without fixed width clipping");
});

test("Task 75: analytics edits confirm with the update popup, daily average keeps 기타, comparison leftovers are gone", () => {
  const analytics = fs.readFileSync(path.join(rootDir, "components/analytics/analytics-view.tsx"), "utf8");
  assert.match(analytics, /onSaved: async \(\{ next \}\) => \{\s*\/\/[^\n]*\n\s*setCompleteAction\("updated"\);/, "popup first, then reload or month move");
  assert.doesNotMatch(analytics, /setEditMessage\("수정 완료"\)/);
  // 달력과 같은 helper·같은 문구를 쓴다. "updated"는 helper가 아이콘을 주지 않아 체크 아이콘이 된다(위 Task 72 실행 확인).
  const calendarView = fs.readFileSync(path.join(rootDir, "components/calendar/calendar-view.tsx"), "utf8");
  for (const source of [analytics, calendarView]) {
    assert.match(source, /\{\.\.\.saveCompletePopupProps\((completeAction|saveCompleteAction), \{[^}]*updated: "소비 내역이 수정되었습니다\.",/, "same copy and check icon as the calendar");
  }
  assert.doesNotMatch(analytics, /showDeletedPopup|sumComparisonTotal|getAnalyticsComparisonPeriod|period\./);

  const comparison = fs.readFileSync(path.join(rootDir, "lib/analytics/comparison.ts"), "utf8");
  assert.doesNotMatch(comparison, /cutoffDay|previousMonth|sumComparisonTotal|getChangePercent/);

  const base = { loading: false, refreshing: false, hasData: true, supabaseConfigured: true, error: "", errorKind: null, retry: () => {} };
  const tx = (id, category, amountVnd, amountKrw) => ({ ...monthlyTransaction, id, category, amountVnd, amountKrw, inputCurrency: "VND", inputAmount: amountVnd });
  // 2026-10(31일): 식비 3,100,000 + 기타 3,100,000 + 주거 31,000,000 → 일평균 200,000(기타 포함, 주거 제외).
  const view = renderAnalyticsForQuery({ ...base, transactions: [tx("food", "식비", "3100000", "161200"), tx("etc", "기타", "3100000", "161200"), tx("rent", "주거", "31000000", "1612000")] });
  const line = view.nodes.find((node) => node.props && node.props["data-analytics-comparison"]);
  assert.equal([line.props.children].flat().join(""), "200,000 VND / 10,400 KRW");
});

test("Task 78: rule-categorized bank notifications register in one tap with the sheet's saving rules", async () => {
  const { buildQuickRegisterDraft, canQuickRegisterBankNotification } = requireProject("lib/bank-notification/quick-register.ts");
  const { calculateTransactionAmounts, validateConvertedTransactionAmounts } = requireProject("lib/fx/transaction-amounts.ts");

  // 등록 가능: 금액이 있고 규칙이 카테고리까지 정한 카드·출금 알림만.
  assert.equal(canQuickRegisterBankNotification(quickNotification), true);
  assert.equal(canQuickRegisterBankNotification({ ...quickNotification, kind: "card_approval", memo: "쇼피", category: "생활" }), true);
  assert.equal(canQuickRegisterBankNotification({ ...quickNotification, category: null }), false, "no rule category → sheet only");
  assert.equal(canQuickRegisterBankNotification({ ...quickNotification, kind: "unparsed" }), false);
  assert.equal(canQuickRegisterBankNotification({ ...quickNotification, amountVnd: null }), false);
  assert.equal(canQuickRegisterBankNotification({ ...quickNotification, amountVnd: "0" }), false);

  // 저장 값: 시트의 VND 고정 저장과 같은 계산, 메모 다듬기, 알림 연결.
  const draft = buildQuickRegisterDraft(quickNotification, { vndToKrw: "0.0056", rateStatus: "정상", clientTransactionId: "c1" });
  const expected = calculateTransactionAmounts("100000", "VND", "0.0056", "0.0056");
  assert.deepEqual({ ...draft }, {
    clientTransactionId: "c1", spentDate: "2026-11-05", category: "주거",
    amountVnd: expected.amountVnd, amountKrw: expected.amountKrw, inputCurrency: "VND", inputAmount: "100000",
    inputToKrw: "0.0056", vndToKrw: "0.0056", exchangeRateStatus: "정상", memo: "집세",
    bankNotificationId: quickNotification.id,
  });
  assert.equal(draft.amountKrw, "560");
  assert.equal(validateConvertedTransactionAmounts(draft), null, "the server's amount check accepts it");
  assert.equal(buildQuickRegisterDraft({ ...quickNotification, memo: "  " }, { vndToKrw: "0.0056", rateStatus: "정상" }).memo, null);
  assert.equal(buildQuickRegisterDraft(quickNotification, { vndToKrw: undefined, rateStatus: "정상" }), null);

  // 오프라인: 저장하지 않고 시트와 같은 문구.
  let harness = createQuickRegisterHarness({ online: false, fetchResponse: () => ({ ok: true, json: async () => ({}) }) });
  let hook = harness.render();
  hook.register(quickNotification);
  hook = harness.render();
  await harness.flush();
  assert.equal(harness.requests.length, 0);
  assert.deepEqual(harness.events, [["error", "알림 등록은 인터넷에 연결된 상태에서 할 수 있습니다."]]);

  // 환율을 다시 받는 중이면 끝난 뒤 새 환율로 저장한다. 성공하면 캐시 반영 후 등록 처리.
  harness = createQuickRegisterHarness({ fetchResponse: () => ({ ok: true, json: async () => ({ transaction: { id: "t-1" } }) }) });
  let resolveRates;
  harness.settings.nextRates = new Promise((resolve) => { resolveRates = resolve; });
  hook = harness.render();
  const registering = hook.register(quickNotification);
  assert.equal(harness.settings.refreshCalls, 1, "asks for the saving rate");
  hook = harness.render();
  assert.equal(hook.registeringId, quickNotification.id);
  await harness.flush();
  assert.equal(harness.requests.length, 0, "never saves before the saving rate arrives");
  hook.register({ ...quickNotification, id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" });
  resolveRates({ ratesToKrw: { VND: "0.0057" }, status: "정상", stale: false });
  await registering;
  await harness.flush();
  hook = harness.render();
  assert.equal(harness.requests.length, 1, "a second tap while one is pending is ignored");
  assert.equal(harness.requests[0].url, "/api/transactions");
  assert.equal(harness.requests[0].body.vndToKrw, "0.0057");
  assert.equal(harness.requests[0].body.amountKrw, "570");
  assert.equal(harness.requests[0].body.bankNotificationId, quickNotification.id);
  assert.equal(harness.cache.applied[0].id, "t-1");
  assert.equal(harness.cache.applied[0].memo, "집세");
  assert.deepEqual(harness.events, [["registered", quickNotification.id, "2026-11-05"]]);
  assert.equal(hook.registeringId, null);

  // 이미 처리된 알림(409) → 목록에서 빼는 경로, 그 밖의 실패·끊김 → 오류 문구.
  const outcomes = [
    [{ ok: false, json: async () => ({ code: "BANK_NOTIFICATION_NOT_PENDING", error: "이미 등록했거나 무시한 알림입니다." }) }, ["unavailable", quickNotification.id, "이미 등록했거나 무시한 알림입니다."]],
    [{ ok: false, json: async () => ({ error: "환율 정보를 확인해 주세요." }) }, ["error", "환율 정보를 확인해 주세요."]],
    [null, ["error", "저장에 실패했습니다."]],
  ];
  for (const [response, event] of outcomes) {
    harness = createQuickRegisterHarness({ fetchResponse: () => { if (!response) throw new TypeError("Load failed"); return response; } });
    hook = harness.render();
    hook.register(quickNotification);
    harness.render();
    await harness.flush();
    hook = harness.render();
    assert.deepEqual(harness.events, [event]);
    assert.equal(harness.cache.applied.length, 0);
    assert.equal(hook.registeringId, null, "the button is usable again");
  }

  // 화면: 등록 가능한 알림에만 버튼, 성공은 시트 저장과 같은 처리(저장 완료 팝업·목록에서 빼기).
  const view = ["components/calendar/calendar-view.tsx", "components/calendar/calendar-bank-notification-list.tsx", "components/calendar/calendar-month-grid.tsx", "components/calendar/calendar-day-detail.tsx", "components/calendar/use-calendar-day-gestures.ts", "components/calendar/calendar-format.ts"].map((file) => fs.readFileSync(path.join(rootDir, file), "utf8")).join("\n");
  assert.match(view, /const registrable = canQuickRegisterBankNotification\(notification\) \? notification : null;/);
  assert.match(view, /\{registrable && \(\s*<button\s+type="button"\s+data-bank-notification-register/);
  assert.match(view, /onRegistered: \(id, date\) => handleBankNotificationSaved\(id, date\)/);
  assert.match(view, /onUnavailable: \(id, nextMessage\) => finishBankNotification\(id, nextMessage\)/);
  assert.match(view, /className="mr-2 h-11 shrink-0/, "44px touch target");
  assert.doesNotMatch(view, /<button[^>]*key=\{notification\.id\}[\s\S]{0,400}data-bank-notification-register/, "no nested buttons");
});

test("Task 79: the calculator clear button empties linked amounts and unlocks every field", () => {
  const hooks = [], effects = [];
  let index = 0;
  const react = {
    useRef: (initial) => { const slot = index++; return hooks[slot] ??= { current: initial }; },
    useState: (initial) => { const slot = index++; if (!(slot in hooks)) hooks[slot] = initial; return [hooks[slot], (value) => { hooks[slot] = value; }]; },
    useMemo: (callback) => callback(),
    useEffect: (callback) => { const slot = index++; if (!(slot in hooks)) effects.push(() => { hooks[slot] = { cleanup: callback() }; }); },
  };
  const context = vm.createContext({ exports: {}, require: (request) => {
    if (request === "react") return react;
    if (request.includes("app-settings-provider")) return { useAppSettings: () => ({ selectedCurrency: "PHP", ratesToKrw: { PHP: "25.3", USD: "1420.5", KRW: "1" }, rateStatus: "정상", loadingSettings: false }) };
    return requireProject(request.slice(2));
  } });
  runTranspiledInContext("components/forms/use-exchange-calculator.ts", context);
  const render = () => { index = 0; const value = context.exports.useExchangeCalculator(); effects.splice(0).forEach((effect) => effect()); return value; };
  let value = render();
  value.handleUsdChange("10");
  value.handleFxAmountChange("500");
  value.handleCurrentRateChange("7.2");
  value = render();
  assert.equal(value.activeCurrency, "USD");
  assert.equal(value.formattedAmountKrw, "14,205");
  value.clearLinkedAmounts();
  value = render();
  assert.equal(value.activeCurrency, null, "every linked field is editable again");
  assert.equal(value.formattedAmountSelected, "");
  assert.equal(value.formattedAmountUsd, "");
  assert.equal(value.formattedAmountKrw, "");
  assert.equal(value.formattedFxAmount, "500", "the gain/loss amount is not touched");
  assert.equal(value.currentRate, "7.2", "an edited rate is kept");
  value.handleKrwChange("25300");
  value = render();
  assert.equal(value.activeCurrency, "KRW");
  assert.equal(value.formattedAmountSelected, "1,000");

  const input = fs.readFileSync(path.join(rootDir, "components/forms/calculator-amount-input.tsx"), "utf8");
  assert.match(input, /const canClear = Boolean\(onClear\) && !readOnly && value !== "";/, "only the field being typed in, and only with an amount");
  assert.match(input, /\{canClear && \(\s*<button\s+type="button"\s+data-calculator-clear\s+aria-label="금액 지우기"/);
  assert.match(input, /onPointerDown=\{\(event\) => event\.preventDefault\(\)\}/, "keeps the keyboard open");
  assert.match(input, /onClear\?\.\(\);\s*inputRef\.current\?\.focus\(\);/);
  assert.match(input, /grid w-10 place-items-center/);
  assert.match(input, /\$\{canClear \? "pr-10" : ""\}/, "the amount text never runs under the button");
  const calculator = fs.readFileSync(path.join(rootDir, "components/forms/exchange-calculator.tsx"), "utf8");
  assert.equal((calculator.match(/onClear=\{clearLinkedAmounts\}/g) ?? []).length, 2, "both currency pairs");
  assert.equal((calculator.match(/onClear=\{onClear\}/g) ?? []).length, 2, "foreign and KRW fields");
});

function electricResponse(month, latestDate, latestMeterValue, readings = []) {
  return {
    summary: {
      month, baseDate: latestDate, baseMeterValue: latestMeterValue, latestDate, latestMeterValue,
      totalUsage: "0", totalAmountVnd: "0", totalAmountKrw: "0", averageDailyAmountVnd: "0", averageDailyAmountKrw: "0",
      daysFromBase: 0, vndToKrw: null, guideMessage: null, electricityRateAmount: "4400", electricityRateCurrency: "VND", electricityRateToKrw: null,
    },
    readings,
    supabaseConfigured: true,
  };
}

test("Task 80: the electric tab browses other months and hints the latest meter value", async () => {
  const hooks = [];
  let index = 0;
  const pendingEffects = [];
  const cleanups = new Map();
  const sameDeps = (left, right) => left && right && left.length === right.length && left.every((value, offset) => value === right[offset]);
  const react = {
    useState: (initial) => {
      const slot = index++;
      if (!(slot in hooks)) hooks[slot] = typeof initial === "function" ? initial() : initial;
      return [hooks[slot], (value) => { hooks[slot] = typeof value === "function" ? value(hooks[slot]) : value; }];
    },
    useRef: (initial) => { const slot = index++; if (!(slot in hooks)) hooks[slot] = { current: initial }; return hooks[slot]; },
    useCallback: (callback, deps) => {
      const slot = index++;
      if (!sameDeps(hooks[slot]?.deps, deps)) hooks[slot] = { deps, callback };
      return hooks[slot].callback;
    },
    useEffect: (callback, deps) => {
      const slot = index++;
      if (!sameDeps(hooks[slot]?.deps, deps)) {
        hooks[slot] = { deps };
        pendingEffects.push(() => { cleanups.get(slot)?.(); cleanups.set(slot, callback()); });
      }
    },
  };
  const cacheMap = new Map();
  const responses = new Map();
  const requests = [];
  const context = vm.createContext({
    exports: {}, AbortController, Promise,
    fetch: async (url) => {
      requests.push(url);
      const body = responses.get(url);
      return { ok: Boolean(body), json: async () => body ?? { error: "없음" } };
    },
    require: (request) => {
      if (request === "react") return react;
      if (request === "@/lib/client/api-request") return compileApiRequestIn(context);
      if (request.includes("response-cache")) {
        return {
          getCachedResponse: (key) => cacheMap.get(key),
          setCachedResponse: (key, data) => cacheMap.set(key, { data, updatedAt: Date.now() }),
          isCachedResponseFresh: (entry, maxAgeMs) => Date.now() - entry.updatedAt < maxAgeMs,
        };
      }
      return requireProject(request.slice(2));
    },
  });
  runTranspiledInContext("components/electric/use-electric-readings.ts", context);
  const render = () => {
    index = 0;
    const value = context.exports.useElectricReadings();
    pendingEffects.splice(0).forEach((effect) => effect());
    return value;
  };
  const settle = async () => {
    for (let round = 0; round < 4; round += 1) {
      await new Promise((resolve) => setImmediate(resolve));
      render();
    }
    return render();
  };

  const november = electricResponse("2026-11", "2026-11-04", "1250.5");
  const october = electricResponse("2026-10", "2026-10-31", "1190");
  responses.set("/api/electric-readings", november);
  responses.set("/api/electric-readings?month=2026-10", october);

  let hook = render();
  hook = await settle();
  assert.equal(hook.month, "2026-11", "starts on the latest reading month");
  assert.equal(hook.data.summary.month, "2026-11");
  assert.deepEqual({ ...hook.latestReading }, { readingDate: "2026-11-04", meterValue: "1250.5" });

  // 지난달로: 그 달만 읽고, 응답 전에는 이번 달 내용을 보여 주지 않는다. 최근 수치는 그대로.
  hook.setMonth("2026-10");
  hook = render();
  assert.equal(hook.month, "2026-10");
  assert.equal(hook.data, null, "no stale month while loading");
  assert.equal(hook.loading, true);
  hook = await settle();
  assert.equal(hook.data.summary.month, "2026-10");
  assert.equal(hook.loading, false);
  assert.equal(hook.latestReading.meterValue, "1250.5", "the hint stays on the newest reading overall");
  assert.ok(requests.includes("/api/electric-readings?month=2026-10"));

  // 지난달 기록을 수정하면 그 달을 보여 주고 최근 기록도 다시 읽는다.
  const latestReads = () => requests.filter((url) => url === "/api/electric-readings").length;
  const before = latestReads();
  hook.update(electricResponse("2026-10", "2026-10-31", "1195"));
  hook = render();
  assert.equal(hook.month, "2026-10");
  assert.equal(hook.data.summary.latestMeterValue, "1195");
  hook = await settle();
  assert.equal(latestReads(), before + 1);

  // 새 달 첫 기록: 저장 응답을 바로 보여 주고, 최근 달이 그 달로 바뀐다.
  const december = electricResponse("2026-12", "2026-12-01", "1300");
  responses.set("/api/electric-readings", december);
  hook.update(december);
  hook = render();
  assert.equal(hook.month, "2026-12");
  assert.equal(hook.data.summary.month, "2026-12");
  hook = await settle();
  assert.equal(hook.latestMonth, "2026-12");
  assert.equal(hook.latestReading.meterValue, "1300");
  assert.equal(hook.data.summary.month, "2026-12");

  // 화면: 제목 양옆 버튼, 다음 달 제한, 최근 수치 placeholder(값을 채우지 않음).
  const view = ["components/electric/electric-view.tsx", "components/electric/electric-rate-form.tsx", "components/electric/electric-reading-form.tsx", "components/electric/electric-month-summary.tsx", "components/electric/electric-reading-history.tsx", "components/electric/electric-meter-format.ts"].map((file) => fs.readFileSync(path.join(rootDir, file), "utf8")).join("\n");
  assert.match(view, /data-electric-month-nav="previous"[\s\S]*?\{viewedMonth \?\? "이번 달"\} 요약[\s\S]*?data-electric-month-nav="next"/);
  assert.match(view, /disabled=\{monthNavDisabled \|\| \(viewedMonth \?\? ""\) >= lastMonth\}/);
  assert.match(view, /const lastMonth = \[todayValue\.slice\(0, 7\), electricQuery\.latestMonth \?\? ""\]\.sort\(\)\.at\(-1\)/);
  assert.match(view, /placeholder=\{latestMeterHint \|\| "0"\}/);
  assert.match(view, /placeholder:text-\[var\(--text-muted\)\]/);
  assert.doesNotMatch(view, /setMeterValue\(electricQuery\.latestReading/, "the hint never becomes the value");
  assert.equal((view.match(/className="grid h-11 w-11 shrink-0 place-items-center rounded-md text-\[var\(--text-secondary\)\]/g) ?? []).length, 2, "44px targets");
});
