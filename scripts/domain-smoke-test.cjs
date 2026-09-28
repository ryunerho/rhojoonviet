#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports */

const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");
const vm = require("node:vm");

const rootDir = process.cwd();
const originalLoad = Module._load;
const originalResolveFilename = Module._resolveFilename;

Module._load = function load(request, parent, isMain) {
  if (request === "server-only") {
    return {};
  }

  return originalLoad.call(this, request, parent, isMain);
};

Module._resolveFilename = function resolveFilename(request, parent, isMain, options) {
  if (request === "server-only") {
    return request;
  }

  if (request.startsWith("@/")) {
    const resolved = resolveProjectModule(request.slice(2));

    if (resolved) {
      return resolved;
    }
  }

  return originalResolveFilename.call(this, request, parent, isMain, options);
};

require.extensions[".ts"] = function compileTypeScript(module, filename) {
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
    fileName: filename,
  });

  module._compile(output.outputText, filename);
};

const tests = [];

function test(name, run) {
  tests.push({ name, run });
}

function requireProject(modulePath) {
  return require(path.join(rootDir, modulePath));
}

function resolveProjectModule(modulePath) {
  const basePath = path.join(rootDir, modulePath);
  const candidates = [
    basePath,
    `${basePath}.ts`,
    `${basePath}.tsx`,
    `${basePath}.js`,
    `${basePath}.cjs`,
    `${basePath}.mjs`,
    path.join(basePath, "index.ts"),
    path.join(basePath, "index.tsx"),
    path.join(basePath, "index.js"),
  ];

  return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
}

function toArrayBuffer(buffer) {
  return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
}

test("login password comparison and rate limiting fail securely", () => {
  const { passwordsMatch } = requireProject("lib/auth/password.ts");
  const {
    checkLoginRateLimit,
    clearLoginFailures,
    recordLoginFailure,
  } = requireProject("lib/auth/login-rate-limit.ts");
  const clientKey = `domain-test-${Date.now()}`;
  const now = Date.now();

  assert.equal(passwordsMatch("correct-password", "correct-password"), true);
  assert.equal(passwordsMatch("wrong-password", "correct-password"), false);

  for (let index = 0; index < 5; index += 1) {
    assert.equal(checkLoginRateLimit(clientKey, now).allowed, true);
    recordLoginFailure(clientKey, now);
  }

  assert.equal(checkLoginRateLimit(clientKey, now).allowed, false);
  clearLoginFailures(clientKey);
  assert.equal(checkLoginRateLimit(clientKey, now).allowed, true);
});

test("Excel preview authorization binds the file and target range", () => {
  const {
    createImportPreviewToken,
    hashImportFile,
    validateImportPreviewToken,
  } = requireProject("lib/db-excel/preview-token.ts");
  const secret = "domain-smoke-preview-secret";
  const fileSha256 = hashImportFile(toArrayBuffer(Buffer.from("workbook-a")));
  const expected = {
    scope: "range",
    from: "2026-05-01",
    to: "2026-05-31",
    fileSha256,
  };
  const token = createImportPreviewToken({
    ...expected,
    expectedExistingRows: 7,
  }, secret);

  assert.equal(validateImportPreviewToken(token, expected, secret)?.expectedExistingRows, 7);
  assert.equal(validateImportPreviewToken(token, { ...expected, to: "2026-06-30" }, secret), null);
  assert.equal(validateImportPreviewToken(token, { ...expected, fileSha256: "changed" }, secret), null);
  assert.equal(validateImportPreviewToken(`${token}tampered`, expected, secret), null);
});

test("money conversion keeps VND/KRW integer values stable", () => {
  const {
    calculateLinkedExchangeAmounts,
    convertKrwToUsd,
    convertKrwToVnd,
    convertUsdToKrw,
    convertVndToKrw,
    formatIntegerAmount,
    formatIntegerString,
    formatUsdAmount,
    sanitizeIntegerInput,
    sanitizeUsdInput,
  } = requireProject("lib/fx/money.ts");

  assert.equal(sanitizeIntegerInput("00₫1,234원"), "1234");
  assert.equal(formatIntegerAmount("001234"), "1,234");
  assert.equal(formatIntegerString("-001234"), "-1,234");
  assert.equal(convertVndToKrw("100000", "0.0056"), "560");
  assert.equal(convertKrwToVnd("560", "0.0056"), "100000");
  assert.equal(sanitizeUsdInput("USD 0012.345"), "12.3");
  assert.equal(formatUsdAmount("1234.50"), "1,234.5");
  assert.equal(convertUsdToKrw("10.2", "1420.50"), "14489");
  assert.equal(convertKrwToUsd("14489", "1420.50"), "10.2");
  assert.deepEqual(
    calculateLinkedExchangeAmounts("VND", "100000", "0.0056", "1420.50"),
    { amountVnd: "100000", amountKrw: "560", amountUsd: "0.4" },
  );
  assert.deepEqual(
    calculateLinkedExchangeAmounts("USD", "10.2", "0.0056", "1420.50"),
    { amountVnd: "2587321", amountKrw: "14489", amountUsd: "10.2" },
  );
  assert.deepEqual(
    calculateLinkedExchangeAmounts("KRW", "14489", "0.0056", "1420.50"),
    { amountVnd: "2587321", amountKrw: "14489", amountUsd: "10.2" },
  );
  assert.deepEqual(
    calculateLinkedExchangeAmounts("VND", "100000", "0.0056", null),
    { amountVnd: "100000", amountKrw: "560", amountUsd: "" },
  );
  assert.throws(() => convertVndToKrw("1000", "0"), /유효하지 않은 환율/);
});

test("exchange rate display formats USD/KRW to one decimal place", () => {
  const { formatUsdToKrwRate } = requireProject("lib/fx/exchange-rate-display.ts");

  assert.equal(formatUsdToKrwRate("1420.49"), "1,420.5");
  assert.equal(formatUsdToKrwRate(null), "");
  assert.equal(formatUsdToKrwRate("0"), "");
});

test("offline transaction sync validates IDs and applies the sync-time rate", () => {
  const {
    convertOfflineTransactionDraft,
    validateOfflineTransactionDraft,
  } = requireProject("lib/transactions/offline-sync.ts");
  const base = {
    clientTransactionId: "2e5c5470-a194-4a70-98cf-9a38d253c2c3",
    spentDate: "2026-07-11",
    category: "식비",
    inputCurrency: "VND",
    inputAmount: "100000",
    memo: "오프라인 입력",
    queuedAt: "2026-07-11T10:00:00.000Z",
  };

  assert.equal(validateOfflineTransactionDraft(base), null);
  assert.equal(
    validateOfflineTransactionDraft({ ...base, clientTransactionId: "not-a-uuid" }),
    "대기 항목 식별자를 확인해 주세요.",
  );
  assert.deepEqual(convertOfflineTransactionDraft(base, "0.0056", "정상"), {
    spentDate: "2026-07-11",
    category: "식비",
    amountVnd: "100000",
    amountKrw: "560",
    inputCurrency: "VND",
    inputAmount: "100000",
    vndToKrw: "0.0056",
    exchangeRateStatus: "정상",
    memo: "오프라인 입력",
  });
});

test("exchange gain/loss helpers format rate and KRW delta", () => {
  const {
    calculateExchangeGainLoss,
    formatExpectedRatePerHundredVnd,
    formatRatePerHundredVnd,
    sanitizeRatePerHundredInput,
  } = requireProject("lib/fx/exchange-gain-loss.ts");

  assert.equal(formatRatePerHundredVnd("0.0056"), "0.56");
  assert.equal(formatExpectedRatePerHundredVnd("5.64"), "5.62");
  assert.equal(sanitizeRatePerHundredInput("05.6789%"), "5.67");
  assert.deepEqual(calculateExchangeGainLoss("1000000", "5.64", "5.62"), {
    type: "gain",
    display: "200 KRW",
  });
  assert.deepEqual(calculateExchangeGainLoss("1000000", "5.62", "5.64"), {
    type: "loss",
    display: "200 KRW",
  });
});

test("calendar month helpers generate stable ranges and grids", () => {
  const {
    addMonths,
    buildCalendarDays,
    getMonthRange,
    isMonthValue,
  } = requireProject("lib/calendar/date.ts");

  assert.equal(addMonths("2026-01", -1), "2025-12");
  assert.deepEqual(getMonthRange("2026-02"), {
    start: "2026-02-01",
    end: "2026-03-01",
  });
  assert.equal(isMonthValue("2026-13"), false);

  const days = buildCalendarDays("2026-05");
  assert.equal(days[0].date, "2026-04-26");
  assert.equal(days.at(-1).date, "2026-06-06");
  assert.equal(days.length, 42);
});

test("calendar daily color basis excludes housing and other categories", () => {
  const {
    buildDailyColorAverageBasis,
    filterDailyColorBasisTransactions,
    getDailyAmountTone,
    groupTransactionsByDate,
    sumTransactions,
  } = requireProject("lib/calendar/transactions.ts");
  const transactions = [
    transaction({ id: "food", spentDate: "2026-05-01", category: "식비", amountVnd: "1000", amountKrw: "6" }),
    transaction({ id: "housing", spentDate: "2026-05-01", category: "주거", amountVnd: "10000000", amountKrw: "60000" }),
    transaction({ id: "other", spentDate: "2026-05-02", category: "기타", amountVnd: "50000000", amountKrw: "300000" }),
    transaction({ id: "life", spentDate: "2026-05-03", category: "생활", amountVnd: "2000", amountKrw: "12" }),
    transaction({ id: "other-with-life", spentDate: "2026-05-03", category: "기타", amountVnd: "70000000", amountKrw: "420000" }),
    transaction({ id: "housing-only-pair", spentDate: "2026-05-04", category: "주거", amountVnd: "80000000", amountKrw: "480000" }),
    transaction({ id: "other-only-pair", spentDate: "2026-05-04", category: "기타", amountVnd: "90000000", amountKrw: "540000" }),
  ];
  const changedExcludedAmounts = transactions.map((item) => ({
    ...item,
    amountVnd: item.category === "주거" || item.category === "기타" ? "1" : item.amountVnd,
  }));

  assert.equal(sumTransactions(transactions, "VND"), "300003000");
  assert.deepEqual(
    filterDailyColorBasisTransactions(transactions).map((item) => item.id),
    ["food", "life"],
  );
  assert.deepEqual(
    buildDailyColorAverageBasis(groupTransactionsByDate(transactions), "VND"),
    { total: "3000", dateCount: 2 },
  );
  assert.deepEqual(
    buildDailyColorAverageBasis(groupTransactionsByDate(changedExcludedAmounts), "VND"),
    { total: "3000", dateCount: 2 },
  );
  assert.equal(getDailyAmountTone("0", "3000", 2), "neutral");
  assert.equal(getDailyAmountTone("1000", "3000", 2), "low");
  assert.equal(getDailyAmountTone("1500", "3000", 2), "normal");
  assert.equal(getDailyAmountTone("2000", "3000", 2), "high");
  assert.equal(getDailyAmountTone("1201400", "15092488", 17), "high");
  assert.equal(getDailyAmountTone("838857", "15092488", 17), "normal");
});

test("service worker replaces stale app shells and announces the update", async () => {
  const source = fs.readFileSync(path.join(rootDir, "public/sw.js"), "utf8");
  const listeners = new Map();
  const deletedKeys = [];
  const messages = [];
  const networkRequests = [];
  const clients = [{ postMessage: (message) => messages.push(message) }];
  const serviceWorker = {
    addEventListener: (type, listener) => listeners.set(type, listener),
    clients: {
      claim: async () => undefined,
      matchAll: async () => clients,
    },
    location: { origin: "https://example.test" },
    skipWaiting: async () => undefined,
  };
  const cacheStorage = {
    delete: async (key) => {
      deletedKeys.push(key);
      return true;
    },
    keys: async () => ["rhojoonviet-shell-v2", "rhojoonviet-shell-v3"],
    open: async () => ({
      addAll: async () => undefined,
      match: async () => new Response("stale"),
      put: async () => undefined,
    }),
  };

  vm.runInNewContext(source, {
    Request,
    Response,
    URL,
    caches: cacheStorage,
    fetch: async (request, options) => {
      networkRequests.push({ request, options });
      return new Response("fresh");
    },
    indexedDB: {},
    self: serviceWorker,
  });

  let activation;
  listeners.get("activate")({
    waitUntil: (promise) => {
      activation = promise;
    },
  });
  await activation;

  assert.deepEqual(deletedKeys, ["rhojoonviet-shell-v2"]);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].type, "APP_SHELL_UPDATED");

  let assetResponse;
  listeners.get("fetch")({
    request: new Request("https://example.test/_next/static/chunks/app.js"),
    respondWith: (promise) => {
      assetResponse = promise;
    },
  });

  assert.equal(await (await assetResponse).text(), "fresh");
  assert.equal(networkRequests.length, 1);
  assert.equal(networkRequests[0].options.cache, "no-cache");
});

test("calendar touch gesture helpers separate scrolling from double taps", () => {
  const {
    hasCalendarTouchMoved,
    isCalendarDoubleTap,
  } = requireProject("lib/calendar/touch-gesture.ts");

  assert.equal(hasCalendarTouchMoved(10, 10, 15, 16), false);
  assert.equal(hasCalendarTouchMoved(10, 10, 10, 21), true);
  assert.equal(
    isCalendarDoubleTap({ date: "2026-07-15", timestamp: 1000 }, "2026-07-15", 1300),
    true,
  );
  assert.equal(
    isCalendarDoubleTap({ date: "2026-07-15", timestamp: 1000 }, "2026-07-16", 1200),
    false,
  );
  assert.equal(
    isCalendarDoubleTap({ date: "2026-07-15", timestamp: 1000 }, "2026-07-15", 1400),
    false,
  );
});

test("memo Enter submits without interfering with line breaks or Korean composition", () => {
  const { shouldSubmitMemoOnEnter } = requireProject("lib/input/memo-submit.ts");

  assert.equal(
    shouldSubmitMemoOnEnter({ key: "Enter", shiftKey: false, isComposing: false, keyCode: 13 }),
    true,
  );
  assert.equal(
    shouldSubmitMemoOnEnter({ key: "Enter", shiftKey: true, isComposing: false, keyCode: 13 }),
    false,
  );
  assert.equal(
    shouldSubmitMemoOnEnter({ key: "Enter", shiftKey: false, isComposing: true, keyCode: 13 }),
    false,
  );
  assert.equal(
    shouldSubmitMemoOnEnter({ key: "Enter", shiftKey: false, isComposing: false, keyCode: 229 }),
    false,
  );
  assert.equal(
    shouldSubmitMemoOnEnter({ key: "a", shiftKey: false, isComposing: false, keyCode: 65 }),
    false,
  );
});

test("analytics summary sorts category totals and filters details by date", () => {
  const {
    filterTransactionsByCategory,
    summarizeByCategory,
  } = requireProject("lib/analytics/summary.ts");

  const transactions = [
    transaction({ id: "food-late", spentDate: "2026-05-03", category: "식비", amountVnd: "1000", amountKrw: "6" }),
    transaction({ id: "life", spentDate: "2026-05-02", category: "생활", amountVnd: "3000", amountKrw: "18" }),
    transaction({ id: "food-early", spentDate: "2026-05-01", category: "식비", amountVnd: "1000", amountKrw: "6" }),
  ];

  assert.deepEqual(
    summarizeByCategory(transactions, "VND").map((summary) => ({
      category: summary.category,
      amount: summary.amount,
      count: summary.count,
      percent: summary.percent,
    })),
    [
      { category: "생활", amount: "3000", count: 1, percent: 60 },
      { category: "식비", amount: "2000", count: 2, percent: 40 },
    ],
  );
  assert.deepEqual(
    filterTransactionsByCategory(transactions, "식비").map((item) => item.id),
    ["food-early", "food-late"],
  );
});

test("electric calculations use the first monthly reading as baseline", () => {
  const { buildElectricReadingsResponse } = requireProject("lib/electric/calculations.ts");

  const response = buildElectricReadingsResponse(
    [
      electricRow("base", "2026-05-03", "100"),
      electricRow("middle", "2026-05-05", "110"),
      electricRow("latest", "2026-05-10", "125"),
    ],
    "2026-05",
    true,
  );

  assert.equal(response.summary.baseDate, "2026-05-03");
  assert.equal(response.summary.latestDate, "2026-05-10");
  assert.equal(response.summary.totalUsage, "25");
  assert.equal(response.summary.totalAmountVnd, "110000");
  assert.equal(response.summary.totalAmountKrw, "550");
  assert.equal(response.summary.averageDailyAmountVnd, "15714");
  assert.equal(response.summary.daysFromBase, 7);

  const latest = response.readings.find((reading) => reading.id === "latest");
  assert.equal(latest.dailyUsage, "15");
  assert.equal(latest.dailyAmountVnd, "13200");
  assert.equal(latest.cumulativeAmountVnd, "110000");
});

test("electric save blocks unconfirmed, stale, and invalid replacements before writing", async () => {
  const existingReading = electricRow("existing-reading", "2026-05-10", 120);
  const body = { readingDate: "2026-05-10", meterValue: "125", vndToKrw: "0.005" };

  for (const replaceExisting of [
    undefined,
    { id: "another-reading", meterValue: "120" },
    { id: existingReading.id, meterValue: "119" },
  ]) {
    const result = await invokeElectricSave({ ...body, replaceExisting }, { existingReading });
    assert.equal(result.status, 409);
    assert.equal(result.payload.code, "ELECTRIC_READING_EXISTS");
    assert.deepEqual(result.payload.existingReading, {
      id: existingReading.id,
      readingDate: body.readingDate,
      meterValue: "120",
    });
    assert.equal(result.rpcCalls.length, 0);
    assert.deepEqual(result.lookups, [{ user_id: null, reading_date: body.readingDate }]);
  }

  const deleted = await invokeElectricSave({
    ...body,
    replaceExisting: { id: existingReading.id, meterValue: "120" },
  });
  assert.equal(deleted.status, 409);
  assert.match(deleted.payload.error, /삭제/);
  assert.equal(deleted.rpcCalls.length, 0);

  const lookupFailed = await invokeElectricSave(body, { lookupError: { message: "mock lookup failure" } });
  assert.equal(lookupFailed.status, 500);
  assert.equal(lookupFailed.rpcCalls.length, 0);
  assert.equal(lookupFailed.loggedErrors.length, 1);

  for (const replaceExisting of [
    null,
    true,
    {},
    { id: "", meterValue: "120" },
    { id: existingReading.id, meterValue: 120 },
    { id: existingReading.id, meterValue: "-1" },
    { id: existingReading.id, meterValue: "120.001" },
  ]) {
    const invalid = await invokeElectricSave({ ...body, replaceExisting }, { existingReading });
    assert.equal(invalid.status, 400);
    assert.equal(invalid.lookups.length, 0);
    assert.equal(invalid.rpcCalls.length, 0);
  }
});

test("electric save accepts a matching normalized confirmation or a new date", async () => {
  const existingReading = electricRow("existing-reading", "2026-05-10", 120);
  const body = { readingDate: "2026-05-10", meterValue: "125.00", vndToKrw: "0.005" };
  const confirmed = await invokeElectricSave({
    ...body,
    replaceExisting: { id: existingReading.id, meterValue: "120.00" },
  }, { existingReading });
  const created = await invokeElectricSave(body);

  for (const result of [confirmed, created]) {
    assert.equal(result.status, 200);
    assert.deepEqual(result.lookups, [{ user_id: null, reading_date: body.readingDate }]);
    assert.deepEqual(result.rpcCalls, [{
      name: "upsert_electric_reading",
      params: {
        p_reading_date: body.readingDate,
        p_meter_value: "125",
        p_rate_vnd_per_unit: 4400,
        p_vnd_to_krw: body.vndToKrw,
      },
    }]);
    assert.deepEqual(result.monthQueries, [{ user_id: null, start: "2026-05-01", end: "2026-06-01" }]);
    assert.equal(result.payload.summary.month, "2026-05");
    assert.equal(result.payload.readings[0].meterValue, "125");
    assert.equal(result.loggedErrors.length, 0);
  }
});

test("Excel export/import parser validates reusable transaction workbook shape", async () => {
  const {
    createTransactionsWorkbookBuffer,
    isValidDateRange,
    parseTransactionsWorkbook,
  } = requireProject("lib/db-excel/transactions.ts");

  assert.equal(isValidDateRange("2026-05-01", "2026-05-31"), true);
  assert.equal(isValidDateRange("2026-05-31", "2026-05-01"), false);

  const workbook = await createTransactionsWorkbookBuffer([
    {
      spent_date: "2026-05-03",
      category: "식비",
      amount_vnd: "100000",
      amount_krw: "560",
      input_currency: "VND",
      input_amount: "100000",
      vnd_to_krw: "0.0056",
      exchange_rate_status: "정상",
      memo: "점심",
    },
  ]);

  const parsed = await parseTransactionsWorkbook(toArrayBuffer(workbook), {
    scope: "range",
    from: "2026-05-01",
    to: "2026-05-31",
  });

  assert.equal(parsed.totalRows, 1);
  assert.equal(parsed.errors.length, 0);
  assert.deepEqual(parsed.validRows[0], {
    spent_date: "2026-05-03",
    category: "식비",
    amount_vnd: "100000",
    amount_krw: "560",
    input_currency: "VND",
    input_amount: "100000",
    vnd_to_krw: "0.0056",
    exchange_rate_status: "정상",
    memo: "점심",
  });

  const outOfRange = await parseTransactionsWorkbook(toArrayBuffer(workbook), {
    scope: "range",
    from: "2026-06-01",
    to: "2026-06-30",
  });

  assert.equal(outOfRange.validRows.length, 0);
  assert.equal(outOfRange.errors[0].column, "spent_date");

  const inconsistentWorkbook = await createTransactionsWorkbookBuffer([
    {
      spent_date: "2026-05-03",
      category: "식비",
      amount_vnd: "100000",
      amount_krw: "999",
      input_currency: "VND",
      input_amount: "100000",
      vnd_to_krw: "0.0056",
      exchange_rate_status: "정상",
      memo: null,
    },
  ]);
  const inconsistent = await parseTransactionsWorkbook(toArrayBuffer(inconsistentWorkbook), {
    scope: "all",
    from: null,
    to: null,
  });

  assert.equal(inconsistent.validRows.length, 0);
  assert.equal(inconsistent.errors.some((error) => error.column === "amount_krw"), true);
});

function transaction(overrides) {
  return {
    id: overrides.id,
    spentDate: overrides.spentDate,
    category: overrides.category,
    amountVnd: overrides.amountVnd,
    amountKrw: overrides.amountKrw,
    inputCurrency: "VND",
    inputAmount: overrides.amountVnd,
    vndToKrw: "0.0056",
    exchangeRateStatus: "정상",
    memo: null,
    createdAt: `${overrides.spentDate}T00:00:00.000Z`,
    updatedAt: `${overrides.spentDate}T00:00:00.000Z`,
  };
}

function electricRow(id, readingDate, meterValue) {
  return {
    id,
    reading_date: readingDate,
    meter_value: meterValue,
    rate_vnd_per_unit: "4400",
    vnd_to_krw: "0.005",
    created_at: `${readingDate}T00:00:00.000Z`,
    updated_at: `${readingDate}T00:00:00.000Z`,
  };
}

async function invokeElectricSave(body, { existingReading = null, lookupError = null } = {}) {
  const supabaseModule = requireProject("lib/supabase/server.ts");
  const originalGetClient = supabaseModule.getSupabaseAdminClient;
  const originalFetch = globalThis.fetch;
  const originalConsoleError = console.error;
  const lookups = [];
  const rpcCalls = [];
  const monthQueries = [];
  const loggedErrors = [];
  let savedRow;
  const client = {
    from(table) {
      assert.equal(table, "electric_meter_readings");
      const filters = {};
      const query = {
        select() { return query; },
        is(column, value) { filters[column] = value; return query; },
        eq(column, value) { filters[column] = value; return query; },
        gte(column, value) { assert.equal(column, "reading_date"); filters.start = value; return query; },
        lt(column, value) { assert.equal(column, "reading_date"); filters.end = value; return query; },
        async maybeSingle() {
          lookups.push(filters);
          return { data: existingReading, error: lookupError };
        },
        async order() {
          monthQueries.push(filters);
          assert.ok(savedRow, "month data should be queried only after a successful save");
          return { data: [savedRow], error: null };
        },
      };
      return query;
    },
    async rpc(name, params) {
      rpcCalls.push({ name, params });
      savedRow = electricRow(existingReading?.id ?? "new-reading", params.p_reading_date, params.p_meter_value);
      return { data: [savedRow], error: null };
    },
  };

  try {
    supabaseModule.getSupabaseAdminClient = () => client;
    globalThis.fetch = async () => { throw new Error("Network access is forbidden in electric route unit tests"); };
    console.error = (...args) => loggedErrors.push(args);
    const { POST } = requireProject("app/api/electric-readings/route.ts");
    const response = await POST(new Request("http://localhost/api/electric-readings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }));
    return {
      status: response.status,
      payload: await response.json(),
      lookups,
      rpcCalls,
      monthQueries,
      loggedErrors,
    };
  } finally {
    supabaseModule.getSupabaseAdminClient = originalGetClient;
    globalThis.fetch = originalFetch;
    console.error = originalConsoleError;
  }
}

(async () => {
  for (const { name, run } of tests) {
    await run();
    console.log(`ok - ${name}`);
  }

  console.log(`domain smoke tests passed: ${tests.length}`);
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
