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
    currency: "PHP",
    from: "2026-05-01",
    to: "2026-05-31",
    fileSha256,
  };
  const token = createImportPreviewToken({
    ...expected,
    expectedExistingRows: 7,
  }, secret);

  assert.equal(validateImportPreviewToken(token, expected, secret)?.expectedExistingRows, 7);
  assert.equal(validateImportPreviewToken(token, { ...expected, currency: "KRW" }, secret), null);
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

test("selected currencies preserve fractional amounts through KRW conversions", () => {
  const { convertCurrencyToKrw, convertKrwToCurrency } = requireProject("lib/fx/money.ts");
  const { getCurrencyFractionDigits, isCurrencyCode } = requireProject("lib/fx/currency.ts");

  assert.equal(isCurrencyCode("PHP"), true);
  assert.equal(isCurrencyCode("KPW"), false);
  assert.equal(convertCurrencyToKrw("100.50", "PHP", "25.3"), "2543");
  assert.equal(convertKrwToCurrency("2543", "PHP", "25.3"), "100.51");
  assert.equal(getCurrencyFractionDigits("CLF"), 4);
  assert.equal(convertCurrencyToKrw("1.0001", "CLF", "10000"), "10001");
  assert.equal(convertKrwToCurrency("78.57142857", "VND", "0.005"), "15714");
});

test("exchange rate display uses one or one hundred units based on KRW value", () => {
  const { formatCurrencyToKrwRate, getRateDisplayUnitCount } = requireProject("lib/fx/exchange-rate-display.ts");

  assert.equal(getRateDisplayUnitCount("0.0056"), 100);
  assert.equal(getRateDisplayUnitCount("0.9999"), 100);
  assert.equal(getRateDisplayUnitCount("1"), 1);
  assert.equal(getRateDisplayUnitCount("21.2658"), 1);
  assert.equal(formatCurrencyToKrwRate("0.0056"), "0.56");
  assert.equal(formatCurrencyToKrwRate("0.053"), "5.30");
  assert.equal(formatCurrencyToKrwRate("21.2658"), "21.26");
  assert.equal(formatCurrencyToKrwRate("14.0628"), "14.06");
  assert.equal(formatCurrencyToKrwRate("1420.49"), "1,420.49");
  assert.equal(formatCurrencyToKrwRate(null), "");
  assert.equal(formatCurrencyToKrwRate("0"), "");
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
  assert.deepEqual(convertOfflineTransactionDraft(base, "0.0056", { VND: "0.0056", KRW: "1" }, "정상"), {
    spentDate: "2026-07-11",
    category: "식비",
    amountVnd: "100000",
    amountKrw: "560",
    inputCurrency: "VND",
    inputAmount: "100000",
    inputToKrw: "0.0056",
    vndToKrw: "0.0056",
    exchangeRateStatus: "정상",
    memo: "오프라인 입력",
  });
});

test("VND transactions keep the typed VND amount and old rows stay editable", () => {
  const { calculateTransactionAmounts, validateConvertedTransactionAmounts: validate } = requireProject("lib/fx/transaction-amounts.ts");
  const rate = "0.05463";

  // 새 VND 입력: amount_vnd는 입력값 그대로(KRW 왕복 시 98005가 됨).
  assert.deepEqual(calculateTransactionAmounts("98000", "VND", rate, rate), { amountVnd: "98000", amountKrw: "5354" });
  assert.deepEqual(calculateTransactionAmounts("0098000", "VND", rate, rate), { amountVnd: "98000", amountKrw: "5354" });
  // 다른 통화는 KRW를 거쳐 VND를 계산한다.
  assert.deepEqual(calculateTransactionAmounts("10.5", "USD", "1400", rate), { amountVnd: "269083", amountKrw: "14700" });
  assert.deepEqual(calculateTransactionAmounts("", "VND", rate, rate), { amountVnd: "", amountKrw: "" });

  const vnd = (amountVnd, amountKrw, inputToKrw) => validate({
    amountVnd, amountKrw, inputCurrency: "VND", inputAmount: "98000", inputToKrw, vndToKrw: rate,
  });
  // 2026-10-14 이전 거래(input_to_krw 없음 → 수정 API가 vnd_to_krw로 채움, 또는 없음).
  assert.equal(vnd("98000", "5354", rate), null);
  assert.equal(vnd("98000", "5354", undefined), null);
  // 2026-10-14~11-02 저장분(KRW 왕복값).
  assert.equal(vnd("98005", "5354", rate), null);
  // 틀린 값은 계속 거부한다.
  assert.match(vnd("98007", "5354", rate), /예상 VND: 98000/);
  assert.match(vnd("98000", "5355", rate), /예상 KRW: 5354/);

  // 모든 옛 VND 금액이 수정 검사를 통과한다.
  for (const r of ["0.05463", "0.0551", "0.05389"]) {
    for (let amount = 1000; amount <= 500000; amount += 1000) {
      const inputAmount = String(amount);
      const amounts = calculateTransactionAmounts(inputAmount, "VND", r, r);
      assert.equal(validate({ ...amounts, inputCurrency: "VND", inputAmount, inputToKrw: r, vndToKrw: r }), null);
    }
  }

  // KRW·외화 거래 검사는 그대로다.
  assert.equal(validate({ amountVnd: "269083", amountKrw: "14700", inputCurrency: "USD", inputAmount: "10.5", inputToKrw: "1400", vndToKrw: rate }), null);
  assert.match(validate({ amountVnd: "269000", amountKrw: "14700", inputCurrency: "USD", inputAmount: "10.5", inputToKrw: "1400", vndToKrw: rate }), /예상 VND: 269083/);
  assert.equal(validate({ amountVnd: "183050", amountKrw: "10000", inputCurrency: "KRW", inputAmount: "10000", inputToKrw: "1", vndToKrw: rate }), null);
});

test("Task 85: transaction record module builds and checks the six stored amount fields", () => {
  const {
    TRANSACTION_RECORD_SELECT,
    buildTransactionRecordAmounts,
    isPositiveCurrencyAmount,
    isPositiveIntegerAmount,
    isStoredRate,
    resolveStoredInputToKrw,
    toTransactionInsertRow,
    validateTransactionAmountFields,
    validateTransactionRateFields,
  } = requireProject("lib/transactions/transaction-record.ts");
  const { validateConvertedTransactionAmounts } = requireProject("lib/fx/transaction-amounts.ts");
  const { convertOfflineTransactionDraft } = requireProject("lib/transactions/offline-sync.ts");
  const { buildQuickRegisterDraft } = requireProject("lib/bank-notification/quick-register.ts");
  const rate = "0.05463";

  // 형식 검사. 정수 금액은 Task 86에서 DB numeric(18, 0)에 맞춰 18자리·앞자리 0 불허로 통일했다.
  assert.equal(isPositiveIntegerAmount("1"), true);
  assert.equal(isPositiveIntegerAmount("9".repeat(18)), true);
  assert.equal(isPositiveIntegerAmount("1".repeat(19)), false, "more than numeric(18, 0)");
  assert.equal(isPositiveIntegerAmount("007"), false, "leading zeros");
  assert.equal(isPositiveIntegerAmount("0"), false);
  assert.equal(isPositiveIntegerAmount("1.5"), false);
  assert.equal(isPositiveIntegerAmount("-1"), false);
  assert.equal(isPositiveCurrencyAmount("10.55", "USD"), true);
  assert.equal(isPositiveCurrencyAmount("10.555", "USD"), false);
  assert.equal(isPositiveCurrencyAmount("10.5", "VND"), false);
  assert.equal(isPositiveCurrencyAmount("1.234", "KWD"), true);
  assert.equal(isPositiveCurrencyAmount("0", "VND"), false);
  assert.equal(isPositiveCurrencyAmount("1".repeat(19), "VND"), false);
  assert.equal(isStoredRate("0.05463"), true);
  assert.equal(isStoredRate("1400"), true);
  assert.equal(isStoredRate("0.123456789"), false, "more than 8 decimals");
  assert.equal(isStoredRate("0"), false);
  assert.equal(isStoredRate(" 0.05 "), false, "the transaction routes do not trim");
  assert.equal(isStoredRate(undefined), false);

  // 금액 4필드: route와 같은 순서·문구.
  const fields = { amountVnd: "269083", amountKrw: "14700", inputCurrency: "USD", inputAmount: "10.5" };
  assert.equal(validateTransactionAmountFields(fields), null);
  assert.equal(validateTransactionAmountFields({ ...fields, amountVnd: "0" }), "VND 금액을 확인해 주세요.");
  assert.equal(validateTransactionAmountFields({ ...fields, amountVnd: 269083 }), "VND 금액을 확인해 주세요.");
  assert.equal(validateTransactionAmountFields({ ...fields, amountKrw: "" }), "KRW 금액을 확인해 주세요.");
  assert.equal(validateTransactionAmountFields({ ...fields, inputCurrency: "usd" }), "입력 통화를 확인해 주세요.");
  assert.equal(validateTransactionAmountFields({ ...fields, inputAmount: "10.555" }), "입력 금액을 확인해 주세요.");
  assert.equal(validateTransactionRateFields({ inputToKrw: "1400", vndToKrw: rate }), null);
  assert.equal(validateTransactionRateFields({ inputToKrw: "0", vndToKrw: rate }), "입력 통화 환율을 확인해 주세요.");
  assert.equal(validateTransactionRateFields({ inputToKrw: "1400" }), "환율을 확인해 주세요.");

  // 옛 거래 입력 통화 환율: [id]/route.ts·수정 시트와 같은 대체값.
  assert.equal(resolveStoredInputToKrw({ inputCurrency: "USD", inputToKrw: "1400", vndToKrw: rate }), "1400");
  assert.equal(resolveStoredInputToKrw({ inputCurrency: "VND", inputToKrw: null, vndToKrw: rate }), rate);
  assert.equal(resolveStoredInputToKrw({ inputCurrency: "VND", inputToKrw: undefined, vndToKrw: rate }), rate);
  assert.equal(resolveStoredInputToKrw({ inputCurrency: "KRW", inputToKrw: null, vndToKrw: rate }), "1");
  assert.equal(resolveStoredInputToKrw({ inputCurrency: "USD", inputToKrw: null, vndToKrw: rate }), null);

  // 저장 금액: 서버 검사를 통과하고, 입력 시트·알림 등록·오프라인 동기화가 지금 만드는 값과 같다.
  const usd = buildTransactionRecordAmounts({ inputCurrency: "USD", inputAmount: "10.5", inputToKrw: "1400", vndToKrw: rate });
  assert.deepEqual({ ...usd }, { ...fields, inputToKrw: "1400", vndToKrw: rate });
  assert.equal(validateConvertedTransactionAmounts(usd), null);
  const vnd = buildTransactionRecordAmounts({ inputCurrency: "VND", inputAmount: "98000", inputToKrw: rate, vndToKrw: rate });
  assert.deepEqual({ ...vnd }, { amountVnd: "98000", amountKrw: "5354", inputCurrency: "VND", inputAmount: "98000", inputToKrw: rate, vndToKrw: rate });
  assert.equal(validateConvertedTransactionAmounts(vnd), null);
  assert.equal(buildTransactionRecordAmounts({ inputCurrency: "VND", inputAmount: "", inputToKrw: rate, vndToKrw: rate }), null);
  assert.equal(buildTransactionRecordAmounts({ inputCurrency: "VND", inputAmount: "1", inputToKrw: "0.0001", vndToKrw: "0.0001" }), null, "rounds to 0 KRW");
  assert.equal(buildTransactionRecordAmounts({ inputCurrency: "USD", inputAmount: "abc", inputToKrw: "1400", vndToKrw: rate }), null);

  const quick = buildQuickRegisterDraft(
    { id: "9f0e7b52-6a3c-4f0a-9a43-3df1f2f0c111", kind: "account_withdrawal", amountVnd: "100000", spentDate: "2026-11-05", memo: "집세", category: "주거" },
    { vndToKrw: "0.0056", rateStatus: "정상" },
  );
  const quickAmounts = buildTransactionRecordAmounts({ inputCurrency: "VND", inputAmount: "100000", inputToKrw: "0.0056", vndToKrw: "0.0056" });
  for (const key of Object.keys(quickAmounts)) assert.equal(quick[key], quickAmounts[key], `quick-register ${key}`);

  const offlineBase = {
    clientTransactionId: "2e5c5470-a194-4a70-98cf-9a38d253c2c3",
    spentDate: "2026-07-11", category: "식비", inputCurrency: "USD", inputAmount: "10.5", memo: null, queuedAt: "2026-07-11T10:00:00.000Z",
  };
  const offline = convertOfflineTransactionDraft(offlineBase, rate, { USD: "1400", VND: rate }, "정상");
  for (const key of Object.keys(usd)) assert.equal(offline[key], usd[key], `offline-sync ${key}`);

  // insert 행: 지금 거래 저장 API와 오프라인 동기화 API의 열과 같다.
  assert.deepEqual(toTransactionInsertRow({ ...offline, clientTransactionId: offlineBase.clientTransactionId }), {
    id: offlineBase.clientTransactionId, user_id: null, spent_date: "2026-07-11", category: "식비",
    amount_vnd: "269083", amount_krw: "14700", input_currency: "USD", input_amount: "10.5",
    input_to_krw: "1400", vnd_to_krw: rate, exchange_rate_status: "정상", memo: null,
  });
  const quickRow = toTransactionInsertRow(quick);
  assert.equal("id" in quickRow, false, "no client ID → DB assigns one");
  assert.equal(quickRow.bank_notification_id, "9f0e7b52-6a3c-4f0a-9a43-3df1f2f0c111");
  assert.equal(quickRow.memo, "집세");
  assert.equal(toTransactionInsertRow({ ...quick, memo: undefined }).memo, null);

  // Task 86: 서버는 select 문자열을 복사하지 않고 module 값을 쓴다.
  for (const route of ["app/api/transactions/route.ts", "app/api/transactions/[id]/route.ts"]) {
    const source = fs.readFileSync(path.join(rootDir, route), "utf8");
    assert.ok(source.includes("TRANSACTION_RECORD_SELECT"), `${route} uses the module select`);
    assert.equal(source.includes(TRANSACTION_RECORD_SELECT), false, `${route} has no copied select string`);
  }
});

test("shared input validators check dates, IDs, memo length and JSON bodies", async () => {
  const { isIsoDate, isUuid, readJsonObject, validateMemo } = requireProject("lib/validation/input.ts");
  const { MEMO_MAX_LENGTH } = requireProject("types/transactions.ts");

  assert.equal(isIsoDate("2026-02-28"), true);
  assert.equal(isIsoDate("2028-02-29"), true);
  assert.equal(isIsoDate("2026-02-29"), false);
  assert.equal(isIsoDate("2026-13-01"), false);
  assert.equal(isIsoDate("2026-1-01"), false);
  assert.equal(isIsoDate(20260101), false);
  assert.equal(isIsoDate(null), false);

  assert.equal(isUuid("2e5c5470-a194-4a70-98cf-9a38d253c2c3"), true);
  assert.equal(isUuid("2E5C5470-A194-4A70-98CF-9A38D253C2C3"), true);
  assert.equal(isUuid("route-smoke-id"), false);
  assert.equal(isUuid("2e5c5470-a194-4a70-98cf-9a38d253c2c3 "), false);
  assert.equal(isUuid(undefined), false);

  assert.equal(validateMemo(null), null);
  assert.equal(validateMemo(undefined), null);
  assert.equal(validateMemo(""), null);
  assert.equal(validateMemo("가".repeat(MEMO_MAX_LENGTH)), null);
  assert.equal(validateMemo("가".repeat(MEMO_MAX_LENGTH + 1)), `메모는 ${MEMO_MAX_LENGTH}자까지 입력할 수 있습니다.`);
  assert.equal(validateMemo(123), "메모 형식을 확인해 주세요.");

  const jsonRequest = (body) => new Request("http://local.test", { method: "POST", body });
  assert.deepEqual(await readJsonObject(jsonRequest('{"memo":"점심"}')), { memo: "점심" });
  assert.equal(await readJsonObject(jsonRequest("{broken")), null);
  assert.equal(await readJsonObject(jsonRequest("")), null);
  assert.equal(await readJsonObject(jsonRequest("null")), null);
  assert.equal(await readJsonObject(jsonRequest("[]")), null);
  assert.equal(await readJsonObject(jsonRequest("42")), null);

  const { validateOfflineTransactionDraft } = requireProject("lib/transactions/offline-sync.ts");
  assert.equal(
    validateOfflineTransactionDraft({
      clientTransactionId: "2e5c5470-a194-4a70-98cf-9a38d253c2c3",
      spentDate: "2026-07-11",
      category: "식비",
      inputCurrency: "VND",
      inputAmount: "100000",
      memo: "가".repeat(MEMO_MAX_LENGTH + 1),
    }),
    `메모는 ${MEMO_MAX_LENGTH}자까지 입력할 수 있습니다.`,
  );
});

test("exchange gain/loss helpers format rate and KRW delta", () => {
  const {
    calculateExchangeGainLoss,
    formatExpectedRate,
    sanitizeRateInput,
  } = requireProject("lib/fx/exchange-gain-loss.ts");

  assert.equal(formatExpectedRate("5.64"), "5.62");
  assert.equal(sanitizeRateInput("05.6789%"), "5.67");
  assert.deepEqual(calculateExchangeGainLoss("1000000", "5.64", "5.62", "VND", 100), {
    type: "gain",
    display: "200 KRW",
  });
  assert.deepEqual(calculateExchangeGainLoss("1000000", "5.62", "5.64", "VND", 100), {
    type: "loss",
    display: "200 KRW",
  });
  assert.deepEqual(calculateExchangeGainLoss("100.50", "1420.50", "1420.00", "USD", 1), {
    type: "gain",
    display: "50 KRW",
  });
  assert.deepEqual(calculateExchangeGainLoss("100", "21.27", "21.25", "PHP", 1), {
    type: "gain",
    display: "2 KRW",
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

test("calendar date labels read as month, day and weekday", () => {
  const { formatDateLabel } = requireProject("lib/calendar/date.ts");
  const now = new Date(2026, 9, 30);

  assert.equal(formatDateLabel("2026-10-30", now), "10월 30일 (금)");
  assert.equal(formatDateLabel("2026-01-04", now), "1월 4일 (일)");
  assert.equal(formatDateLabel("2025-12-31", now), "2025년 12월 31일 (수)", "other years keep the year");
  assert.equal(formatDateLabel("2026-02-30", now), "2026-02-30", "invalid dates fall back to the raw value");
  assert.equal(formatDateLabel("", now), "");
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
  const mixedCurrencyTransactions = [
    transaction({ id: "vnd-source", spentDate: "2026-05-05", category: "식비", amountVnd: "10000", amountKrw: "100", inputCurrency: "VND", inputAmount: "10000" }),
    transaction({ id: "php-source", spentDate: "2026-05-05", category: "생활", amountVnd: "10000", amountKrw: "100", inputCurrency: "PHP", inputAmount: "50" }),
    transaction({ id: "vnd-next-day", spentDate: "2026-05-06", category: "생활", amountVnd: "20000", amountKrw: "200", inputCurrency: "VND", inputAmount: "20000" }),
  ];
  assert.deepEqual(
    buildDailyColorAverageBasis(groupTransactionsByDate(mixedCurrencyTransactions), "PHP", { PHP: "2" }),
    { total: "200", dateCount: 2 },
  );
  assert.equal(getDailyAmountTone("0", "3000", 2), "neutral");
  assert.equal(getDailyAmountTone("1000", "3000", 2), "low");
  assert.equal(getDailyAmountTone("1500", "3000", 2), "normal");
  assert.equal(getDailyAmountTone("2000", "3000", 2), "high");
  assert.equal(getDailyAmountTone("1201400", "15092488", 17), "high");
  assert.equal(getDailyAmountTone("838857", "15092488", 17), "normal");
});

test("calendar aggregates currencies with four decimal minor units", () => {
  const { formatCalendarAmount, sumColorBasisAmounts } = requireProject("lib/calendar/transactions.ts");
  const entries = [
    transaction({ id: "clf-a", inputCurrency: "CLF", inputAmount: "0.0001" }),
    transaction({ id: "clf-b", inputCurrency: "CLF", inputAmount: "0.0002" }),
  ];
  assert.equal(sumColorBasisAmounts(entries, "CLF"), "0.0003");
  assert.equal(formatCalendarAmount("0.0001", "CLF"), "0.0001");
});

test("calendar and analytics use the same saved input amount when currencies match", () => {
  const { sumTransactions } = requireProject("lib/calendar/transactions.ts");
  const { getTransactionAmount, sumCurrencyAmounts } = requireProject("lib/analytics/summary.ts");
  const transactions = [
    transaction({ id: "vnd-rounds-down", spentDate: "2026-05-08", amountVnd: "101", amountKrw: "1", inputCurrency: "VND", inputAmount: "101" }),
    transaction({ id: "vnd-rounds-up", spentDate: "2026-05-09", amountVnd: "205", amountKrw: "1", inputCurrency: "VND", inputAmount: "205" }),
  ];
  const ratesToKrw = { VND: "0.006" };
  const analyticsTotal = sumCurrencyAmounts(transactions.map((item) => getTransactionAmount(item, "VND", ratesToKrw)));

  assert.equal(analyticsTotal, "306");
  assert.equal(sumTransactions(transactions, "VND", ratesToKrw), analyticsTotal);
});

test("currency search matches substrings in localized names, English names, and codes", () => {
  const { filterCurrencyOptions } = requireProject("lib/settings/currency-search.ts");
  const options = [
    { code: "TJS", nameKo: "타지키스탄 소모니", nameEn: "Tajikistani somoni" },
    { code: "TWD", nameKo: "신 타이완 달러", nameEn: "New Taiwan dollar" },
    { code: "PHP", nameKo: "필리핀 페소", nameEn: "Philippine peso" },
  ];

  assert.deepEqual(filterCurrencyOptions(options, "타").map((option) => option.code), ["TJS", "TWD"]);
  assert.deepEqual(filterCurrencyOptions(options, "타이완").map((option) => option.code), ["TWD"]);
  assert.deepEqual(filterCurrencyOptions(options, "TAIWAN").map((option) => option.code), ["TWD"]);
  assert.deepEqual(filterCurrencyOptions(options, "hp").map((option) => option.code), ["PHP"]);
  assert.deepEqual(filterCurrencyOptions(options, "pep").map((option) => option.code), ["PHP"]);
  assert.deepEqual(filterCurrencyOptions(options, "").map((option) => option.code), ["TJS", "TWD", "PHP"]);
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
  const precise = summarizeByCategory([
    transaction({ id: "clf", category: "생활", inputCurrency: "CLF", inputAmount: "1.0001", amountKrw: "10001" }),
  ], "CLF");
  assert.equal(precise[0].amount, "1.0001");
});

test("analytics preserves matching input amounts and converts mismatched currencies from stored KRW", () => {
  const { summarizeByCategory } = requireProject("lib/analytics/summary.ts");
  const transactions = [
    transaction({
      id: "vnd-entry",
      spentDate: "2026-10-10",
      category: "식비",
      amountVnd: "100000",
      amountKrw: "500",
      inputCurrency: "VND",
      inputAmount: "100000",
    }),
    transaction({
      id: "php-entry",
      spentDate: "2026-10-14",
      category: "생활",
      amountVnd: "200000",
      amountKrw: "1000",
      inputCurrency: "PHP",
      inputAmount: "500",
    }),
  ];

  const summaries = summarizeByCategory(transactions, "PHP", { PHP: "2" });
  assert.deepEqual(
    summaries.map(({ category, amount, count }) => ({ category, amount, count })),
    [
      { category: "생활", amount: "500", count: 1 },
      { category: "식비", amount: "250", count: 1 },
    ],
  );
  assert.equal(transactions[0].inputCurrency, "VND");
  assert.equal(transactions[0].inputAmount, "100000");
  assert.equal(transactions[0].amountKrw, "500");
  const vndView = summarizeByCategory([transactions[1]], "VND", { VND: "0.01" });
  assert.equal(vndView[0].amount, "100000", "a mismatched PHP record uses stored KRW and the current VND rate");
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
  assert.equal(response.summary.averageDailyAmountKrw, "78.57142857");
  assert.equal(response.summary.averageDailyAmountVnd, "15714");
  assert.equal(response.summary.daysFromBase, 7);

  const latest = response.readings.find((reading) => reading.id === "latest");
  assert.equal(latest.dailyUsage, "15");
  assert.equal(latest.dailyAmountVnd, "13200");
  assert.equal(latest.cumulativeAmountVnd, "110000");
});

test("electric totals keep each reading's saved currency tariff and conversion rate", () => {
  const { buildElectricReadingsResponse } = requireProject("lib/electric/calculations.ts");
  const rows = [
    electricRow("base", "2026-05-03", "100"),
    { ...electricRow("vnd-segment", "2026-05-05", "110"), rate_amount_per_unit: "4400", rate_currency: "VND", rate_to_krw: "0.005" },
    { ...electricRow("php-segment", "2026-05-10", "120"), rate_amount_per_unit: "50", rate_currency: "PHP", rate_to_krw: "0.5" },
  ];

  const response = buildElectricReadingsResponse(rows, "2026-05", true);
  assert.equal(response.summary.totalAmountKrw, "470");
  assert.equal(response.readings.find((reading) => reading.id === "vnd-segment").dailyAmountKrw, "110");
  const phpReading = response.readings.find((reading) => reading.id === "php-segment");
  assert.equal(phpReading.dailyAmountKrw, "50");
  assert.equal(phpReading.cumulativeAmountKrw, "470");
});

test("electric update reports a duplicate date with a code the edit form shows as a popup", async () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const currentRow = electricRow(id, "2026-05-10", "120");
  const duplicate = await invokeElectricUpdate(id, { meterValue: "120", readingDate: "2026-05-12" }, {
    currentRow,
    rpcError: { message: "Electric reading date already exists" },
  });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.payload.code, "ELECTRIC_READING_DATE_EXISTS");
  assert.match(duplicate.payload.error, /이미/);
  assert.deepEqual(duplicate.rpcCalls, [{
    name: "update_electric_reading",
    params: { p_id: id, p_meter_value: "120", p_reading_date: "2026-05-12" },
  }]);

  const otherMonth = await invokeElectricUpdate(id, { meterValue: "120", readingDate: "2026-06-01" }, { currentRow });
  assert.equal(otherMonth.status, 400);
  assert.equal(otherMonth.payload.code, undefined);
  assert.equal(otherMonth.rpcCalls.length, 0);

  const view = fs.readFileSync(path.join(rootDir, "components/electric/electric-view.tsx"), "utf8");
  // 날짜 중복 → 수정 팝업 처리는 controller hook 동작 테스트(Task 92)가 확인한다.
  assert.match(view, /<NoticeDialog[\s\S]*?title=\{editNotice\.title\}/);
});

test("other electric update errors also reach the edit popup instead of the top status line", async () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const currentRow = electricRow(id, "2026-05-10", "120");
  const lower = await invokeElectricUpdate(id, { meterValue: "90", readingDate: "2026-05-10" }, {
    currentRow,
    rpcError: { message: "Electric reading is lower than previous reading" },
  });
  assert.equal(lower.status, 400);
  assert.match(lower.payload.error, /작습니다/);

  // 화면 쪽: 이 오류가 위쪽 상태 문구가 아니라 수정 팝업으로 가는지는 controller hook 동작 테스트(Task 92)가 확인한다.
});

test("category chips keep the focused field so the iPhone keyboard stays open", () => {
  const context = vm.createContext({ exports: {}, require: (name) => {
    if (name === "react/jsx-runtime") return require(name);
    if (name === "@/types/transactions") return { SPENDING_CATEGORIES: ["식비", "교통"] };
    throw new Error(`Unexpected category chips import: ${name}`);
  } });
  const file = "components/ui/category-chips.tsx";
  vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(rootDir, file), "utf8"), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }, fileName: file,
  }).outputText, context);
  const chosen = [];
  const tree = context.exports.CategoryChips({ value: "식비", onChange: (category) => chosen.push(category) });
  const buttons = tree.props.children[1].props.children;
  assert.equal(buttons.length, 2);
  for (const button of buttons) {
    let prevented = false;
    button.props.onMouseDown({ preventDefault() { prevented = true; } });
    assert.equal(prevented, true, "mousedown on a chip must not move focus away from the input");
  }
  buttons[1].props.onClick();
  assert.deepEqual(chosen, ["교통"]);

  for (const sheet of ["components/calendar/calendar-quick-add-sheet.tsx", "components/transactions/transaction-edit-sheet.tsx"]) {
    assert.match(fs.readFileSync(path.join(rootDir, sheet), "utf8"), /<CategoryChips\b/, `${sheet} uses the shared chips`);
  }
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
      name: "upsert_electric_reading_multi_currency",
      params: {
        p_reading_date: body.readingDate,
        p_meter_value: "125",
        p_rate_vnd_per_unit: "4400",
        p_vnd_to_krw: body.vndToKrw,
        p_rate_amount_per_unit: "4400",
        p_rate_currency: "VND",
        p_rate_to_krw: "0.005",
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
    currency: "VND",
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
    input_to_krw: "0.0056",
    vnd_to_krw: "0.0056",
    exchange_rate_status: "정상",
    memo: "점심",
  });

  const outOfRange = await parseTransactionsWorkbook(toArrayBuffer(workbook), {
    scope: "range",
    currency: "VND",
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
    currency: "VND",
    from: null,
    to: null,
  });

  assert.equal(inconsistent.validRows.length, 0);
  assert.equal(inconsistent.errors.some((error) => error.column === "amount_krw"), true);
});

test("Excel export reads all 1055/2001 rows, tied ordering, and smaller server pages", async () => {
  const { parseTransactionsWorkbook, TRANSACTION_EXCEL_COLUMNS } = requireProject("lib/db-excel/transactions.ts");
  const ExcelJS = require("exceljs");

  for (const [size, cap] of [[1055, 1000], [2001, 1000], [1055, 137], [1000, 1000], [0, 1000]]) {
    const rows = Array.from({ length: size }, (_, index) => exportRow(index));
    const result = await invokeTransactionExport(rows.toReversed(), { cap });
    assert.equal(result.response.status, 200);
    assert.match(result.response.headers.get("Content-Type"), /spreadsheetml/);
    assert.equal(result.response.headers.get("Content-Disposition"), 'attachment; filename="transactions-VND-all.xlsx"');
    assert.equal(result.response.headers.get("Cache-Control"), "no-store");
    assert.equal(result.workbookCalls, 1);
    assert.equal(result.queries.length, Math.max(1, Math.ceil(size / cap)) + 1);
    assertExportQueries(result.queries);

    const workbook = await result.response.arrayBuffer();
    const loaded = new ExcelJS.Workbook();
    await loaded.xlsx.load(workbook);
    const sheet = loaded.getWorksheet("transactions");
    assert.equal(sheet.rowCount, size + 1);
    assert.deepEqual(sheet.getRow(1).values.slice(1), [...TRANSACTION_EXCEL_COLUMNS]);

    if (size > 0) {
      const parsed = await parseTransactionsWorkbook(workbook, { scope: "all", currency: "VND", from: null, to: null });
      assert.equal(parsed.errors.length, 0);
      assert.equal(parsed.totalRows, size);
      assert.equal(new Set(parsed.validRows.map((row) => row.memo)).size, size);
      assert.deepEqual(parsed.validRows, rows.map(exportFields));
    }
  }
});

test("Excel period export preserves inclusive dates, personal scope, and stored monetary values", async () => {
  const { parseTransactionsWorkbook } = requireProject("lib/db-excel/transactions.ts");
  const rows = Array.from({ length: 1055 }, (_, index) => exportRow(index, {
    spent_date: index < 600 ? "2026-05-01" : "2026-05-31",
  }));
  const result = await invokeTransactionExport([
    exportRow(2000, { spent_date: "2026-04-30" }),
    ...rows.toReversed(),
    exportRow(2001, { spent_date: "2026-06-01" }),
    exportRow(2002, { user_id: "another-user" }),
  ], { search: "scope=range&currency=VND&from=2026-05-01&to=2026-05-31" });
  assert.equal(result.response.status, 200);
  assert.equal(result.response.headers.get("Content-Disposition"), 'attachment; filename="transactions-VND-2026-05-01_2026-05-31.xlsx"');
  assertExportQueries(result.queries, { from: "2026-05-01", to: "2026-05-31", currency: "VND" });
  const parsed = await parseTransactionsWorkbook(await result.response.arrayBuffer(), {
    scope: "range", currency: "VND", from: "2026-05-01", to: "2026-05-31",
  });
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.totalRows, 1055);
  assert.deepEqual(parsed.validRows, rows.map(exportFields));
});

test("Excel export returns only the requested input currency", async () => {
  const ExcelJS = require("exceljs");
  const phpRow = exportRow(1, {
    input_currency: "PHP",
    input_amount: "10.00",
    input_to_krw: "25.3",
    amount_krw: "253",
    amount_vnd: "45179",
    vnd_to_krw: "0.0056",
  });
  const result = await invokeTransactionExport([exportRow(0), phpRow], {
    search: "scope=all&currency=PHP",
  });

  assert.equal(result.response.status, 200);
  assert.equal(result.response.headers.get("Content-Disposition"), 'attachment; filename="transactions-PHP-all.xlsx"');
  assertExportQueries(result.queries, null, "PHP");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await result.response.arrayBuffer());
  const sheet = workbook.getWorksheet("transactions");
  assert.equal(sheet.rowCount, 2);
  assert.equal(sheet.getRow(2).getCell(5).value, "PHP");
});

test("Excel export refuses partial or unverifiable reads without creating a workbook", async () => {
  const rows = Array.from({ length: 2001 }, (_, index) => exportRow(index));
  const cases = [
    ["middle page error", (result, query) => query.range?.[0] === 1000 ? { ...result, error: { message: "synthetic page failure" } } : result],
    ["middle page exception", (result, query) => { if (query.range?.[0] === 1000) throw new Error("synthetic transport failure"); return result; }],
    ["missing middle page", (result, query) => query.range?.[0] === 1000 ? { ...result, data: [] } : result],
    ["missing tail", (result, query) => query.range?.[0] === 2000 ? { ...result, data: [] } : result],
    ["skipped row", (result, query) => query.range?.[0] === 1000 ? { ...result, data: result.data.slice(1) } : query.range?.[0] === 1999 ? { ...result, data: [rows[2000]] } : result],
    ["duplicate across pages", (result, query) => query.range?.[0] === 1000 ? { ...result, data: [rows[999], ...result.data.slice(1)] } : result],
    ["duplicate within page", (result, query) => query.range?.[0] === 0 ? { ...result, data: [rows[0], rows[0], ...result.data.slice(2)] } : result],
    ["missing ID", (result, query) => query.range?.[0] === 0 ? { ...result, data: [{ ...rows[0], id: null }, ...result.data.slice(1)] } : result],
    ["count increases", (result, query) => query.range?.[0] === 1000 ? { ...result, count: rows.length + 1 } : result],
    ["count decreases", (result, query) => query.range?.[0] === 1000 ? { ...result, count: rows.length - 1 } : result],
    ["absent page count", (result) => ({ ...result, count: null })],
    ["invalid page count", (result) => ({ ...result, count: -1 })],
    ["null page data", (result) => ({ ...result, data: null })],
    ["too many rows", (result, query) => query.range?.[0] === 0 ? { ...result, data: rows.slice(0, 1001) } : result],
    ["more rows than total", (result) => ({ ...result, count: 999 })],
    ["final count changes", (result, query) => query.options.head ? { ...result, count: rows.length + 1 } : result],
    ["absent final count", (result, query) => query.options.head ? { ...result, count: null } : result],
    ["final count error", (result, query) => query.options.head ? { ...result, error: { message: "synthetic count failure" } } : result],
  ];

  for (const [name, override] of cases) {
    const result = await invokeTransactionExport(rows, { override });
    assert.equal(result.response.status, 500, name);
    assert.match(result.response.headers.get("Content-Type"), /application\/json/, name);
    assert.equal(result.response.headers.get("Content-Disposition"), null, name);
    assert.match((await result.response.json()).error, /다시 시도/, name);
    assert.equal(result.workbookCalls, 0, name);
    assert.equal(result.loggedErrors.length, 1, name);
  }
});

test("Excel export validates scope and configuration before querying", async () => {
  for (const search of ["", "scope=bad", "scope=range", "scope=range&from=2026-05-31&to=2026-05-01"]) {
    const result = await invokeTransactionExport([], { search });
    assert.equal(result.response.status, 400);
    assert.equal(result.queries.length, 0);
    assert.equal(result.workbookCalls, 0);
  }
  const result = await invokeTransactionExport([], { configured: false });
  assert.equal(result.response.status, 503);
  assert.equal(result.queries.length, 0);
  assert.equal(result.workbookCalls, 0);
});

function exportRow(index, overrides = {}) {
  const id = `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
  return {
    id,
    user_id: null,
    created_at: "2026-05-03T00:00:00.000Z",
    spent_date: "2026-05-03",
    category: "식비",
    amount_vnd: "9007199254740994",
    amount_krw: "4503599627370497",
    input_currency: "VND",
    input_amount: "9007199254740994",
    input_to_krw: "0.5",
    vnd_to_krw: "0.5",
    exchange_rate_status: "정상",
    memo: `합성 거래 ${id}`,
    ...overrides,
  };
}

function exportFields(row) {
  const { TRANSACTION_EXCEL_COLUMNS } = requireProject("lib/db-excel/transactions.ts");
  return Object.fromEntries(TRANSACTION_EXCEL_COLUMNS.map((column) => [column, row[column]]));
}

function assertExportQueries(queries, range = null, currency = range?.currency ?? "VND") {
  for (const [index, query] of queries.entries()) {
    assert.equal(query.table, "transactions");
    assert.deepEqual(query.filters, range
      ? { user_id: null, from: range.from, to: range.to, input_currency: currency }
      : { user_id: null, input_currency: currency });
    assert.equal(query.options.count, "exact");
    if (index === queries.length - 1) {
      assert.equal(query.options.head, true);
      assert.equal(query.columns, "id");
      assert.equal(query.range, null);
    } else {
      assert.equal(query.options.head, false);
      assert.ok(query.columns.split(", ").includes("id"));
      assert.deepEqual(query.orders, ["spent_date", "created_at", "id"].map((column) => ({ column, ascending: true })));
      assert.equal(query.range[1] - query.range[0] + 1, 1000);
    }
  }
}

async function invokeTransactionExport(rows, { cap = 1000, search = "scope=all&currency=VND", override = (result) => result, configured = true } = {}) {
  const supabaseModule = requireProject("lib/supabase/server.ts");
  const excelModule = requireProject("lib/db-excel/transactions.ts");
  const originalGetClient = supabaseModule.getSupabaseAdminClient;
  const originalCreateWorkbook = excelModule.createTransactionsWorkbookBuffer;
  const originalFetch = globalThis.fetch;
  const originalConsoleError = console.error;
  const queries = [];
  const loggedErrors = [];
  let workbookCalls = 0;
  const client = {
    from(table) {
      const recorded = { table, filters: {}, orders: [], range: null };
      const query = {
        select(columns, options) { recorded.columns = columns; recorded.options = options; return query; },
        is(column, value) { assert.equal(column, "user_id"); recorded.filters[column] = value; return query; },
        eq(column, value) { recorded.filters[column] = value; return query; },
        gte(column, value) { assert.equal(column, "spent_date"); recorded.filters.from = value; return query; },
        lte(column, value) { assert.equal(column, "spent_date"); recorded.filters.to = value; return query; },
        order(column, options) { recorded.orders.push({ column, ...options }); return query; },
        range(from, to) { recorded.range = [from, to]; return query; },
        then(resolve, reject) {
          return Promise.resolve().then(() => {
            queries.push(recorded);
            const matching = rows.filter((row) => row.user_id === recorded.filters.user_id
              && (!recorded.filters.input_currency || row.input_currency === recorded.filters.input_currency)
              && (!recorded.filters.from || row.spent_date >= recorded.filters.from)
              && (!recorded.filters.to || row.spent_date <= recorded.filters.to));
            matching.sort((left, right) => {
              for (const { column, ascending } of recorded.orders) {
                if (left[column] !== right[column]) return (left[column] < right[column] ? -1 : 1) * (ascending ? 1 : -1);
              }
              return 0;
            });
            const data = recorded.options.head ? null : matching.slice(recorded.range[0], Math.min(recorded.range[1] + 1, recorded.range[0] + cap));
            return override({ data, count: matching.length, error: null }, recorded);
          }).then(resolve, reject);
        },
      };
      return query;
    },
  };

  try {
    supabaseModule.getSupabaseAdminClient = () => configured ? client : null;
    excelModule.createTransactionsWorkbookBuffer = (...args) => { workbookCalls += 1; return originalCreateWorkbook(...args); };
    globalThis.fetch = async () => { throw new Error("Network access is forbidden in Excel export route unit tests"); };
    console.error = (...args) => loggedErrors.push(args);
    const { GET } = requireProject("app/api/transactions/export/route.ts");
    const response = await GET(new Request(`http://localhost/api/transactions/export?${search}`));
    return { response, queries, loggedErrors, workbookCalls };
  } finally {
    supabaseModule.getSupabaseAdminClient = originalGetClient;
    excelModule.createTransactionsWorkbookBuffer = originalCreateWorkbook;
    globalThis.fetch = originalFetch;
    console.error = originalConsoleError;
  }
}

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
    ...overrides,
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

async function invokeElectricSave(body, { existingReading = null, lookupError = null, rateSettings = null, serverRatesToKrw = null } = {}) {
  const supabaseModule = requireProject("lib/supabase/server.ts");
  const exchangeModule = requireProject("lib/fx/server-exchange-rate.ts");
  const originalGetClient = supabaseModule.getSupabaseAdminClient;
  const originalGetExchangeRates = exchangeModule.getCurrentExchangeRates;
  const originalFetch = globalThis.fetch;
  const originalConsoleError = console.error;
  const lookups = [];
  const rpcCalls = [];
  const monthQueries = [];
  const loggedErrors = [];
  let savedRow;
  const client = {
    from(table) {
      if (table === "app_settings") {
        const query = {
          select() { return query; },
          eq() { return query; },
          async maybeSingle() {
            return {
              data: rateSettings ?? {
                electricity_rate_amount: "4400",
                electricity_rate_currency: "VND",
                electricity_rate_to_krw: "0.005",
              },
              error: null,
            };
          },
        };
        return query;
      }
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
      savedRow = {
        ...electricRow(existingReading?.id ?? "new-reading", params.p_reading_date, params.p_meter_value),
        rate_vnd_per_unit: params.p_rate_vnd_per_unit,
        vnd_to_krw: params.p_vnd_to_krw,
        rate_amount_per_unit: params.p_rate_amount_per_unit,
        rate_currency: params.p_rate_currency,
        rate_to_krw: params.p_rate_to_krw,
      };
      return { data: [savedRow], error: null };
    },
  };

  try {
    supabaseModule.getSupabaseAdminClient = () => client;
    exchangeModule.getCurrentExchangeRates = async () => ({
      vndToKrw: "0.005",
      status: "정상",
      usdToKrw: "1400",
      usdStatus: "정상",
      ratesToKrw: serverRatesToKrw ?? { VND: "0.005", KRW: "1", USD: "1400" },
    });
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
    exchangeModule.getCurrentExchangeRates = originalGetExchangeRates;
    globalThis.fetch = originalFetch;
    console.error = originalConsoleError;
  }
}

async function invokeElectricUpdate(id, body, { currentRow, rpcError = null }) {
  const supabaseModule = requireProject("lib/supabase/server.ts");
  const originalGetClient = supabaseModule.getSupabaseAdminClient;
  const originalConsoleError = console.error;
  const rpcCalls = [];
  const client = {
    from(table) {
      assert.equal(table, "electric_meter_readings");
      const query = {
        select() { return query; },
        is() { return query; },
        eq() { return query; },
        async maybeSingle() { return { data: currentRow, error: null }; },
      };
      return query;
    },
    async rpc(name, params) {
      rpcCalls.push({ name, params });
      return { data: null, error: rpcError };
    },
  };

  try {
    supabaseModule.getSupabaseAdminClient = () => client;
    console.error = () => {};
    const { PATCH } = requireProject("app/api/electric-readings/[id]/route.ts");
    const response = await PATCH(new Request(`http://localhost/api/electric-readings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }), { params: Promise.resolve({ id }) });
    return { status: response.status, payload: await response.json(), rpcCalls };
  } finally {
    supabaseModule.getSupabaseAdminClient = originalGetClient;
    console.error = originalConsoleError;
  }
}

function createLogoutHarness(fetchLogout, { cacheFailure = false, clearGate = null } = {}) {
  const hooks = [];
  let hookIndex = 0;
  const cacheNames = new Set(["rhojoonviet-shell-test", "unrelated-cache"]);
  const events = [];
  const outbox = [{ clientTransactionId: "synthetic-pending", inputAmount: "10000" }];
  const storage = createFakeStorage();
  storage.setItem("rhojoonviet.cache.v1:/api/transactions/calendar?month=2026-10", JSON.stringify({ data: { transactions: [] }, updatedAt: Date.now() }));
  storage.setItem("unrelated-app-key", "keep-me");
  const context = vm.createContext({
    exports: {},
    fetch: async (url, options) => {
      assert.equal(url, "/api/logout");
      assert.deepEqual(JSON.parse(JSON.stringify(options)), { method: "POST", cache: "no-store" });
      events.push("fetch");
      return fetchLogout();
    },
    navigator: { serviceWorker: { controller: { postMessage: (message) => events.push(message.type) } } },
    caches: {
      keys: async () => {
        if (cacheFailure) throw new Error("Synthetic cache failure");
        if (clearGate) await clearGate;
        return [...cacheNames];
      },
      delete: async (name) => { events.push(`delete:${name}`); return cacheNames.delete(name); },
    },
    window: {
      caches: {},
      localStorage: storage,
      location: { replace: (url) => events.push(`navigate:${url}`) },
      get indexedDB() { throw new Error("Logout must never access the outbox"); },
    },
  });
  const compile = (file) => ts.transpileModule(fs.readFileSync(path.join(rootDir, file), "utf8"), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    fileName: file,
  }).outputText;
  vm.runInContext(compile("lib/pwa/app-cache.ts"), context);
  const cacheExports = context.exports;
  context.exports = {};
  vm.runInContext(`(function () { ${compile("lib/client/persistent-cache.ts")} })()`, context);
  const persistentCache = context.exports;
  context.exports = {};
  context.require = (request) => {
    if (request === "react") return {
      useEffect: () => {},
      useState: (initial) => {
        const index = hookIndex++;
        if (!(index in hooks)) hooks[index] = initial;
        return [hooks[index], (value) => { hooks[index] = value; }];
      },
      useRef: (initial) => {
        const index = hookIndex++;
        if (!(index in hooks)) hooks[index] = { current: initial };
        return hooks[index];
      },
      useId: () => "synthetic-logout-error",
    };
    if (request === "react/jsx-runtime") return require(request);
    if (request === "lucide-react") return { LogOut: "svg" };
    if (request === "@/components/ui/action-button") return { ActionButton: "button" };
    if (request === "@/lib/pwa/app-cache") return cacheExports;
    if (request === "@/lib/client/persistent-cache") return persistentCache;
    throw new Error(`Unexpected logout component import: ${request}`);
  };
  vm.runInContext(compile("components/auth/logout-button.tsx"), context);
  const render = () => {
    hookIndex = 0;
    const root = context.exports.LogoutButton();
    const children = root.props.children;
    return {
      button: children.find((child) => child?.type === "button"),
      alert: children.find((child) => child?.props.role === "alert") || null,
    };
  };
  return { render, events, cacheNames, outbox, storage };
}

const flushLogout = () => new Promise((resolve) => setImmediate(resolve));

test("logout UI success clears shell and ledger caches before navigation and preserves outbox", async () => {
  const harness = createLogoutHarness(async () => ({ ok: true }));
  harness.render().button.props.onClick();
  assert.equal(harness.render().button.props.disabled, true);
  await flushLogout();
  assert.deepEqual(harness.events, ["fetch", "CLEAR_APP_CACHE", "delete:rhojoonviet-shell-test", "navigate:/login"]);
  assert.deepEqual([...harness.cacheNames], ["unrelated-cache"]);
  assert.deepEqual(harness.outbox, [{ clientTransactionId: "synthetic-pending", inputAmount: "10000" }]);
  assert.deepEqual(
    Object.keys(harness.storage.snapshot()).filter((key) => key.startsWith("rhojoonviet.cache.v1:")),
    [],
    "로그아웃하면 이 기기에 남은 가계부 조회 캐시도 지운다",
  );
  assert.equal(harness.storage.getItem("unrelated-app-key"), "keep-me");
  assert.equal(harness.render().button.props.disabled, true, "keep locked until the document navigates");
});

test("logout UI HTTP and network failures keep caches and allow an accessible retry", async () => {
  for (const failure of [500, 401, 403, "network"]) {
    let fail = true;
    const harness = createLogoutHarness(async () => {
      if (fail && failure === "network") throw new Error("Synthetic lost response");
      return { ok: !fail, status: fail ? failure : 200 };
    });
    harness.render().button.props.onClick();
    await flushLogout();
    const { button, alert } = harness.render();
    assert.deepEqual(harness.events, ["fetch"]);
    assert.equal(harness.cacheNames.size, 2);
    assert.equal(harness.outbox.length, 1);
    assert.equal(button.props.disabled, false);
    assert.equal(button.props["aria-busy"], false);
    assert.equal(alert.props.role, "alert");
    assert.equal(button.props["aria-describedby"], alert.props.id);
    assert.match(alert.props.children, /로그아웃을 확인하지 못했습니다.*다시 시도/);
    assert.equal(button.props.children[1], "로그아웃 다시 시도");
    fail = false;
    button.props.onClick();
    assert.equal(harness.render().alert, null, "retry clears stale feedback");
    await flushLogout();
    assert.deepEqual(harness.events, ["fetch", "fetch", "CLEAR_APP_CACHE", "delete:rhojoonviet-shell-test", "navigate:/login"]);
  }
});

test("logout UI blocks same-tick and delayed repeated clicks through cache cleanup", async () => {
  let respond;
  let finishClearing;
  const response = new Promise((resolve) => { respond = resolve; });
  const clearGate = new Promise((resolve) => { finishClearing = resolve; });
  const harness = createLogoutHarness(() => response, { clearGate });
  const initialClick = harness.render().button.props.onClick;
  initialClick();
  initialClick();
  harness.render().button.props.onClick();
  await flushLogout();
  assert.deepEqual(harness.events, ["fetch"]);
  assert.equal(harness.render().button.props["aria-busy"], true);
  assert.equal(harness.cacheNames.size, 2);
  respond({ ok: true });
  await flushLogout();
  initialClick();
  assert.deepEqual(harness.events, ["fetch", "CLEAR_APP_CACHE"]);
  finishClearing();
  await flushLogout();
  assert.equal(harness.events.filter((event) => event === "fetch").length, 1);
  assert.equal(harness.events.at(-1), "navigate:/login");
  assert.equal(harness.outbox.length, 1);
});

test("logout UI still navigates after successful server logout if cache storage rejects", async () => {
  const harness = createLogoutHarness(async () => ({ ok: true }), { cacheFailure: true });
  harness.render().button.props.onClick();
  await flushLogout();
  assert.deepEqual(harness.events, ["fetch", "CLEAR_APP_CACHE", "navigate:/login"]);
  assert.equal(harness.render().alert, null);
  assert.equal(harness.outbox.length, 1);
});

function createFakeStorage() {
  const entries = new Map();
  return {
    get length() { return entries.size; },
    key: (index) => [...entries.keys()][index] ?? null,
    getItem: (key) => (entries.has(key) ? entries.get(key) : null),
    setItem: (key, value) => { entries.set(key, String(value)); },
    removeItem: (key) => { entries.delete(key); },
    clear: () => entries.clear(),
    snapshot: () => Object.fromEntries(entries),
  };
}

// 조회 hook이 쓰는 api-request를 같은 vm context에서 불러온다(context의 가짜 fetch를 쓰도록, Task 96).
function compileApiRequestIn(context) {
  const saved = context.exports;
  context.exports = {};
  vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(rootDir, "lib/client/api-request.ts"), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }, fileName: "api-request.ts",
  }).outputText, context);
  const loaded = context.exports;
  context.exports = saved;
  return loaded;
}

function createMonthlyQueryHarness(fetchResponse, sharedStorage = createFakeStorage()) {
  const hooks = [];
  let index = 0;
  let options;
  const effects = [];
  const timers = new Map();
  let nextTimer = 0;
  const requests = [];
  const events = new Map();
  const sameDeps = (left, right) => left && right && left.length === right.length && left.every((value, offset) => value === right[offset]);
  const context = vm.createContext({
    exports: {}, AbortController,
    setTimeout: (callback) => { const id = ++nextTimer; timers.set(id, callback); return id; },
    clearTimeout: (id) => timers.delete(id),
    fetch: (url, settings) => { requests.push({ url, signal: settings.signal }); return fetchResponse(url, settings, requests.length); },
    window: { addEventListener: (name, handler) => events.set(name, handler), removeEventListener: (name, handler) => { if (events.get(name) === handler) events.delete(name); }, localStorage: sharedStorage },
  });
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
      if (!sameDeps(hooks[slot]?.deps, deps)) effects.push(() => { hooks[slot]?.cleanup?.(); hooks[slot] = { deps, cleanup: callback() }; });
    },
  };
  const compile = (file) => ts.transpileModule(fs.readFileSync(path.join(rootDir, file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }, fileName: file,
  }).outputText;
  vm.runInContext(`(function () { ${compile("lib/client/response-cache.ts")} })()`, context);
  const cache = context.exports;
  context.exports = {};
  vm.runInContext(`(function () { ${compile("lib/client/persistent-cache.ts")} })()`, context);
  const persistentCache = context.exports;
  context.exports = {};
  context.require = (request) => {
    if (request === "react") return react;
    if (request === "@/components/pwa/pwa-provider") return { TRANSACTIONS_SYNCED_EVENT: "synthetic-transactions-synced" };
    if (request === "@/lib/client/response-cache") return cache;
    if (request === "@/lib/client/persistent-cache") return persistentCache;
    if (request === "@/lib/client/transaction-cache") return transactionCache;
    if (request === "@/lib/client/api-request") return compileApiRequestIn(context);
    throw new Error(`Unexpected monthly query import: ${request}`);
  };
  vm.runInContext(`(function () { ${compile("lib/client/transaction-cache.ts")} })()`, context);
  const transactionCache = context.exports;
  context.exports = {};
  vm.runInContext(`(function () { ${compile("components/transactions/use-monthly-transactions.ts")} })()`, context);
  const render = (next = options) => {
    options = next;
    index = 0;
    const query = context.exports.useMonthlyTransactions(options);
    effects.splice(0).forEach((effect) => effect());
    return query;
  };
  return { render, requests, cache, persistentCache, transactionCache, storage: sharedStorage, timers, expire: () => [...timers.values()].forEach((callback) => callback()),
    sync: () => events.get("synthetic-transactions-synced")?.(),
    hide: () => hooks.forEach((hook) => {
      if (hook && Object.hasOwn(hook, "cleanup")) {
        hook.cleanup?.();
        hook.cleanup = undefined;
        hook.deps = undefined;
      }
    }),
    unmount: () => hooks.forEach((hook) => hook?.cleanup?.()),
  };
}

const analyticsQueryOptions = (month = "2026-10") => ({ url: `/api/transactions/analytics?from=${month}-01&to=${month}-28`, errorMessage: "분석 조회 실패", requestTimeoutMs: 15_000, retainPreviousData: true });
const monthlyPayload = (transactions = [], supabaseConfigured = true) => ({ transactions, supabaseConfigured });
const monthlyResponse = (data, status = 200) => ({ ok: status === 200, status, json: async () => data });
const monthlyTransaction = { id: "synthetic-u02", spentDate: "2026-10-01", category: "식비", amountVnd: "12345", amountKrw: "679", inputCurrency: "VND", vndToKrw: "0.055", memo: "U02 합성 항목" };

test("monthly query distinguishes loading, HTTP status even with invalid JSON, network, timeout and retry", async () => {
  for (const kind of ["unauthorized", "unavailable", "network", "timeout", "request"]) {
    let failing = true;
    const harness = createMonthlyQueryHarness(async (_url, { signal }) => {
      if (!failing) return monthlyResponse(monthlyPayload());
      if (kind === "timeout") return new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true }));
      if (kind === "network") throw new Error("Synthetic connection lost");
      if (kind === "request") return monthlyResponse({ error: "Synthetic server error" }, 500);
      return { ok: false, status: kind === "unauthorized" ? 401 : 503, json: async () => { throw new Error("Synthetic HTML response"); } };
    });
    let query = harness.render(analyticsQueryOptions());
    assert.equal(query.loading, true);
    assert.equal(query.hasData, false);
    await flushLogout();
    if (kind === "timeout") { harness.expire(); await flushLogout(); }
    query = harness.render();
    assert.equal(query.loading, false, kind);
    assert.equal(query.refreshing, false, kind);
    assert.equal(query.hasData, false, kind);
    assert.equal(query.errorKind, kind);
    assert.equal(harness.timers.size, 0);
    failing = false;
    await query.retry();
    query = harness.render();
    assert.equal(query.hasData, true, "successful empty data is distinct from failure");
    assert.equal(query.errorKind, null);
    assert.equal(query.transactions.length, 0);
    harness.unmount();
  }
});

test("monthly query retains only same-month confirmed data, merges retries and clears monthly caches on 401", async () => {
  let mode = "success";
  let resolveRetry;
  const harness = createMonthlyQueryHarness(async () => {
    if (mode === "pending") return new Promise((resolve) => { resolveRetry = resolve; });
    return mode === "success" ? monthlyResponse(monthlyPayload([monthlyTransaction])) : monthlyResponse({ error: "Synthetic failure" }, mode === "401" ? 401 : 503);
  });
  harness.render(analyticsQueryOptions());
  await flushLogout();
  let query = harness.render();
  assert.equal(query.transactions[0].amountVnd, "12345");
  mode = "503";
  harness.cache.deleteCachedResponses(() => true);
  await query.reload();
  query = harness.render();
  assert.equal(query.errorKind, "unavailable");
  assert.equal(query.hasData, true, "invalidation does not turn a same-month confirmed result into zero");
  assert.equal(query.transactions[0].id, monthlyTransaction.id);
  mode = "pending";
  const retry = query.retry();
  const duplicate = query.retry();
  await flushLogout();
  assert.equal(harness.requests.length, 3);
  assert.equal(harness.render().refreshing, true);
  resolveRetry(monthlyResponse(monthlyPayload([monthlyTransaction])));
  await Promise.all([retry, duplicate]);
  harness.cache.setCachedResponse("/api/transactions/analytics?another-month", monthlyPayload([monthlyTransaction]));
  harness.cache.setCachedResponse("/api/transactions/calendar?month=2026-09", monthlyPayload([monthlyTransaction]));
  harness.cache.setCachedResponse("/api/exchange-rate", { unrelated: true });
  mode = "401";
  await harness.render().reload();
  query = harness.render();
  assert.equal(query.hasData, false);
  assert.equal(query.transactions.length, 0);
  assert.equal(query.errorKind, "unauthorized");
  assert.equal(harness.cache.getCachedResponse("/api/transactions/analytics?another-month"), undefined);
  assert.equal(harness.cache.getCachedResponse("/api/transactions/calendar?month=2026-09"), undefined);
  assert.equal(harness.cache.getCachedResponse("/api/exchange-rate").data.unrelated, true);
  harness.render(analyticsQueryOptions("2026-09"));
  await flushLogout();
  assert.equal(harness.render().hasData, false, "previous month cannot leak into the requested month");
  harness.unmount();
});

test("monthly force reload and sync supersede older requests; month change and unmount cancel work", async () => {
  const pending = [];
  const harness = createMonthlyQueryHarness((_url, { signal }) => new Promise((resolve) => pending.push({ signal, resolve })));
  harness.render(analyticsQueryOptions());
  await flushLogout();
  const forced = harness.render().reload();
  await flushLogout();
  assert.equal(pending[0].signal.aborted, true);
  assert.equal(pending.length, 2, "mutation reload must not merge with pre-mutation read");
  pending[1].resolve(monthlyResponse(monthlyPayload([monthlyTransaction])));
  await forced;
  pending[0].resolve(monthlyResponse(monthlyPayload()));
  await flushLogout();
  assert.equal(harness.render().transactions.length, 1, "late old snapshot cannot overwrite the new result");
  harness.sync();
  await flushLogout();
  const oldMonth = pending.at(-1);
  harness.render(analyticsQueryOptions("2026-09"));
  await flushLogout();
  assert.equal(oldMonth.signal.aborted, true);
  assert.equal(harness.render().hasData, false);
  oldMonth.resolve(monthlyResponse(monthlyPayload([monthlyTransaction])));
  await flushLogout();
  assert.equal(harness.render().hasData, false);
  harness.unmount();
  assert.equal(pending.at(-1).signal.aborted, true);
  pending.at(-1).resolve(monthlyResponse(monthlyPayload()));
  await flushLogout();
  assert.equal(harness.timers.size, 0);
});

test("monthly legacy calendar defaults and nonconfigured responses remain distinct from errors", async () => {
  let fail = false;
  const harness = createMonthlyQueryHarness(async () => fail ? monthlyResponse({ error: "failure" }, 503) : monthlyResponse(monthlyPayload([], false)));
  const options = { url: "/api/transactions/calendar?month=2026-10", errorMessage: "calendar failure" };
  harness.render(options);
  await flushLogout();
  let query = harness.render();
  assert.equal(query.hasData, true);
  assert.equal(query.supabaseConfigured, false);
  assert.equal(query.errorKind, null);
  fail = true;
  harness.transactionCache.invalidateMonthlyTransactionsCache();
  await query.reload();
  query = harness.render();
  assert.equal(query.hasData, false);
  assert.equal(query.errorKind, "unavailable");
  assert.equal(harness.timers.size, 0, "calendar does not opt into the analytics timeout");
  harness.unmount();
});

test("saving a transaction updates only that month cache entry and drops stale analytics", () => {
  const harness = createMonthlyQueryHarness(async () => monthlyResponse(monthlyPayload()));
  const octoberUrl = "/api/transactions/calendar?month=2026-10";
  const septemberUrl = "/api/transactions/calendar?month=2026-09";
  const analyticsUrl = "/api/transactions/analytics?from=2026-10-01&to=2026-10-31";
  const septemberTransaction = { ...monthlyTransaction, id: "synthetic-u09", spentDate: "2026-09-20" };
  const octoberPayload = monthlyPayload([monthlyTransaction]);
  const septemberPayload = monthlyPayload([septemberTransaction]);

  for (const seed of [octoberUrl, septemberUrl, analyticsUrl]) {
    harness.cache.setCachedResponse(seed, seed === analyticsUrl ? { totals: { krw: "999" } } : seed === septemberUrl ? septemberPayload : octoberPayload);
    harness.persistentCache.writePersistedEntry(seed, seed === analyticsUrl ? { totals: { krw: "999" } } : seed === septemberUrl ? septemberPayload : octoberPayload);
  }

  const saved = { ...monthlyTransaction, id: "synthetic-u10", spentDate: "2026-10-05", amountVnd: "50000", amountKrw: "2750" };
  harness.transactionCache.applyTransactionToCache(saved);

  const readOctober = (payload) => payload.data.transactions;
  // vm 안에서 만들어진 배열은 프로토타입이 달라 deepStrictEqual로 비교할 수 없어 현재 렐름의 배열로 옮긴다.
  const ids = (transactions) => Array.from(transactions, (item) => item.id);
  const memoryOctober = readOctober(harness.cache.getCachedResponse(octoberUrl));
  const storedOctober = readOctober(harness.persistentCache.readPersistedEntry(octoberUrl));
  assert.deepEqual(ids(memoryOctober), [monthlyTransaction.id, saved.id], "saved row is appended in date order");
  assert.deepEqual(ids(storedOctober), [monthlyTransaction.id, saved.id], "persisted cache stays in sync with the screen");
  assert.equal(memoryOctober[1].amountKrw, "2750");
  assert.deepEqual(ids(readOctober(harness.cache.getCachedResponse(septemberUrl))), [septemberTransaction.id]);
  assert.deepEqual(ids(readOctober(harness.persistentCache.readPersistedEntry(septemberUrl))), [septemberTransaction.id]);
  assert.equal(harness.cache.getCachedResponse(analyticsUrl), undefined);
  assert.equal(harness.persistentCache.readPersistedEntry(analyticsUrl), null);

  harness.transactionCache.applyTransactionToCache({ ...saved, spentDate: "2026-10-01", amountKrw: "3000" });
  const replaced = readOctober(harness.cache.getCachedResponse(octoberUrl));
  assert.equal(replaced.length, 2, "editing an existing row replaces it instead of duplicating");
  assert.equal(replaced.find((item) => item.id === saved.id).amountKrw, "3000");
  assert.equal(readOctober(harness.persistentCache.readPersistedEntry(octoberUrl)).length, 2);

  harness.cache.setCachedResponse("/api/transactions/calendar?month=2026-10", { error: "synthetic failure" });
  harness.transactionCache.applyTransactionToCache(saved);
  assert.equal(harness.cache.getCachedResponse("/api/transactions/calendar?month=2026-10").data.error, "synthetic failure", "a non-month payload is never rewritten");
});

test("the last confirmed month survives a reload and is revalidated in the background", async () => {
  const storage = createFakeStorage();
  const url = "/api/transactions/calendar?month=2026-10";
  const options = { url, errorMessage: "calendar failure" };
  const first = createMonthlyQueryHarness(async () => monthlyResponse(monthlyPayload([monthlyTransaction])), storage);
  first.render(options);
  await flushLogout();
  first.unmount();
  assert.equal(first.render().transactions.length, 1);

  const storedKey = Object.keys(storage.snapshot()).find((key) => key.endsWith(url));
  assert.ok(storedKey, "a successful response is written to storage");
  const stored = JSON.parse(storage.getItem(storedKey));
  storage.setItem(storedKey, JSON.stringify({ ...stored, updatedAt: Date.now() - 5 * 60 * 1000 }));

  let resolveSecond;
  const second = createMonthlyQueryHarness(() => new Promise((resolve) => { resolveSecond = resolve; }), storage);
  second.render(options);
  await flushLogout();
  let query = second.render();
  assert.equal(query.loading, false, "stored data is painted without waiting for the network");
  assert.equal(query.hasData, true);
  assert.equal(query.transactions[0].id, monthlyTransaction.id);
  assert.equal(second.requests.length, 1, "stale stored data is still revalidated");

  resolveSecond(monthlyResponse(monthlyPayload([monthlyTransaction, { ...monthlyTransaction, id: "synthetic-u11", spentDate: "2026-10-07" }])));
  await flushLogout();
  assert.equal(second.render().transactions.length, 2);

  second.transactionCache.invalidateMonthlyTransactionsCache();
  assert.deepEqual(Object.keys(storage.snapshot()).filter((key) => key.includes("/api/transactions/")), []);
  second.unmount();
});

function renderAnalyticsForQuery(query, editingTransaction = null) {
  const context = vm.createContext({ exports: {}, require: (request) => {
    if (request === "react") return { useState: (initial) => [typeof initial === "function" ? initial() : initial, () => {}], useMemo: (fn) => fn(), useEffect: () => {} };
    if (request === "react/jsx-runtime") return require(request);
    if (request === "lucide-react") return { ChevronLeft: "svg", ChevronRight: "svg", Trash2: "svg" };
    if (request.includes("transaction-save-complete-popup")) return { TransactionSaveCompletePopup: "Popup" };
    if (request.includes("use-monthly-transactions")) return { useMonthlyTransactions: () => query };
    if (request.includes("app-settings-provider")) return { useAppSettings: () => ({ selectedCurrency: "VND", selectedCurrencyVersion: 0, ratesToKrw: { VND: "0.0056", KRW: "1" } }) };
    if (request.includes("use-transaction-edit")) return { useTransactionEdit: () => ({ editingTransaction, openEdit: () => {} }) };
    if (request.includes("transaction-edit-sheet")) return { TransactionEditSheet: "EditSheet" };
    if (request.includes("currency-toggle")) return { CurrencyToggle: "CurrencyToggle" };
    if (request.includes("status-message")) return { StatusMessage: "StatusMessage" };
    if (request === "@/lib/calendar/date") return { ...requireProject("lib/calendar/date.ts"), getCurrentMonthValue: () => "2026-10" };
    return requireProject(request.slice(2));
  } });
  vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(rootDir, "components/analytics/analytics-view.tsx"), "utf8"), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }, fileName: "analytics-view.tsx",
  }).outputText, context);
  const root = context.exports.AnalyticsView();
  const nodes = [];
  const collect = (node) => {
    if (Array.isArray(node)) return node.forEach(collect);
    if (node === null || node === undefined || typeof node === "boolean") return;
    nodes.push(node);
    if (typeof node.type === "function") collect(node.type(node.props));
    else if (node.props) collect(node.props.children);
  };
  collect(root);
  return { root, nodes, text: nodes.filter((node) => typeof node === "string" || typeof node === "number").join(" ") };
}

test("analytics UI shows zero only for confirmed empty results and hides counts and cache labels", () => {
  const base = { loading: false, refreshing: false, hasData: false, supabaseConfigured: true, transactions: [], error: "", errorKind: null, retry: () => {} };
  for (const query of [{ ...base, loading: true }, { ...base, error: "failure", errorKind: "unauthorized" }, { ...base, error: "failure", errorKind: "unavailable" }, { ...base, error: "failure", errorKind: "timeout" }, { ...base, error: "failure", errorKind: "network" }, { ...base, hasData: true, supabaseConfigured: false }]) {
    const view = renderAnalyticsForQuery(query);
    assert.equal(view.nodes.filter((node) => node.type === "section").length, 0);
    assert.equal(view.nodes.some((node) => node.type === "EditSheet"), false);
    assert.equal(view.text.includes("0 VND"), false);
    assert.equal(view.text.includes("소비 데이터가 없습니다"), false);
  }
  const empty = renderAnalyticsForQuery({ ...base, hasData: true });
  assert.match(empty.text, /0 VND/);
  assert.match(empty.text, /소비 데이터가 없습니다/);
  const currencyToggle = empty.nodes.find((node) => node.type === "CurrencyToggle");
  assert.deepEqual([...currencyToggle.props.options], ["VND", "KRW"]);
  assert.equal(currencyToggle.props.currency, "VND");
  const previousQuery = { ...base, hasData: true, transactions: [monthlyTransaction], error: "failure", errorKind: "unavailable" };
  const previous = renderAnalyticsForQuery(previousQuery);
  assert.doesNotMatch(previous.text, /이전 조회 결과|\d+건/);
  assert.match(previous.text, /표시된 내역은 최신 정보가 아닐 수 있습니다/);
  assert.match(previous.text, /121,250 VND/);
  const detail = previous.nodes.find((node) => node.type === "button" && node.props.children?.[0]?.props?.children?.[0]?.props?.children === requireProject("lib/calendar/date.ts").formatDateLabel("2026-10-01"));
  assert.equal(detail.props.disabled, true);
  assert.equal(previous.nodes.some((node) => node.type === "EditSheet"), false);
  assert.equal(renderAnalyticsForQuery(previousQuery, monthlyTransaction).nodes.some((node) => node.type === "EditSheet"), true, "keep an already open sheet mounted during non-auth failures");
  assert.equal(renderAnalyticsForQuery({ ...base, hasData: true, refreshing: true, transactions: [monthlyTransaction] }, monthlyTransaction).nodes.some((node) => node.type === "EditSheet"), true, "background revalidation must preserve unsaved form state");
  assert.equal(renderAnalyticsForQuery({ ...base, error: "failure", errorKind: "unauthorized" }, monthlyTransaction).nodes.some((node) => node.type === "EditSheet"), false);
  const configuredTimeout = renderAnalyticsForQuery({ ...base, hasData: true, supabaseConfigured: false, error: "failure", errorKind: "timeout" });
  assert.match(configuredTimeout.text, /응답이 늦어/);
  const fresh = renderAnalyticsForQuery({ ...base, hasData: true, transactions: [monthlyTransaction] }, monthlyTransaction);
  assert.equal(fresh.nodes.some((node) => node.type === "EditSheet"), true);
  assert.equal(renderAnalyticsForQuery({ ...base, hasData: true, transactions: [monthlyTransaction] }, { ...monthlyTransaction, spentDate: "2026-09-01" }).nodes.some((node) => node.type === "EditSheet"), false, "an old-month sheet cannot appear under the newly selected month");
});

test("login next preserves app tabs and inert query data with an idempotent same-origin result", () => {
  const { normalizeLoginNextPath } = requireProject("lib/auth/login-next.ts");
  const allowed = ["/", ...["calendar", "analytics", "calculator", "electric", "database", "spending"].map((tab) => `/?tab=${tab}`),
    "/?tab=database&memo=100%25#entries", "/?tab=analytics&return=https%3A%2F%2Fevil.invalid", "/?memo=%2F%2Fexample.invalid", "/?memo=한글#항목", "/?memo=%ED%95%9C%EA%B8%80", "/?memo=%25AB", "/?memo=a%20b"];
  for (const candidate of allowed) {
    const normalized = normalizeLoginNextPath(candidate);
    assert.equal(normalized, new URL(candidate, "https://app.example").pathname + new URL(candidate, "https://app.example").search + new URL(candidate, "https://app.example").hash);
    assert.equal(normalizeLoginNextPath(normalized), normalized);
    for (const origin of ["https://app.example", "http://127.0.0.1:3335"]) assert.equal(new URL(normalized, origin).origin, origin);
  }
  assert.equal(normalizeLoginNextPath(["/?tab=analytics", "/\\evil.invalid"]), "/?tab=analytics");
  assert.equal(normalizeLoginNextPath(["/\\evil.invalid", "/?tab=analytics"]), "/");
});

test("login next blocks external login API dot-path encoded control and bounded decoding bypasses", () => {
  const { normalizeLoginNextPath } = requireProject("lib/auth/login-next.ts");
  const rejected = [null, undefined, {}, [], 123, "", " ", " /?tab=database", "https://app.example/?tab=database", "https://evil.invalid", "javascript:alert(1)", "//evil.invalid", "///evil.invalid", "/\\evil.invalid", "\\evil.invalid", "/login", "/login/", "/login?next=/", "/LOGIN", "/api/login", "/private", "/a/..", "/login/..", "/a/../?tab=analytics", "/./?tab=analytics", "/%2e/", "/%2e%2e/", "/%2flogin", "/%6cogin", "/%3ftab=database", "/%23database", "/?tab=analytics&q=%5c", "/?tab=analytics&q=%255C", "/?tab=analytics&q=%5%63"];
  for (const candidate of rejected) assert.equal(normalizeLoginNextPath(candidate), "/", String(candidate));
  for (const code of [...Array.from({ length: 32 }, (_, i) => i), ...Array.from({ length: 33 }, (_, i) => i + 127)]) {
    const character = String.fromCharCode(code);
    const encoded = encodeURIComponent(character);
    for (const fragment of [character, encoded, encoded.replaceAll("%", "%25")]) assert.equal(normalizeLoginNextPath(`/?tab=database&q=${fragment}`), "/", `control ${code}`);
  }
  let nested = "%5c";
  for (let level = 0; level < 12; level++) {
    assert.equal(normalizeLoginNextPath(`/?tab=database&q=${nested}`), "/");
    nested = nested.replaceAll("%", "%25");
  }
  const boundary = "/?q=" + "a".repeat(4092);
  assert.equal(normalizeLoginNextPath(boundary), boundary);
  assert.equal(normalizeLoginNextPath(boundary + "a"), "/");
  assert.equal(normalizeLoginNextPath("/?q=" + "한".repeat(1000)), "/", "serialized length also obeys the cap");
});

function createLoginNextModule(file, imports, globals = {}) {
  const context = vm.createContext({ exports: {}, URL, ...globals, require: (name) => {
    if (name === "@/lib/auth/login-next") return requireProject("lib/auth/login-next.ts");
    if (name === "@/lib/auth/request-origin") return requireProject("lib/auth/request-origin.ts");
    if (name === "react/jsx-runtime") return require(name);
    if (name in imports) return imports[name];
    throw new Error(`Unexpected login next import: ${name}`);
  } });
  const compiled = ts.transpileModule(fs.readFileSync(path.join(rootDir, file), "utf8"), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }, fileName: file });
  vm.runInContext(compiled.outputText, context);
  return context.exports;
}

test("login page and successful client navigation share the same normalization contract", async () => {
  const { normalizeLoginNextPath } = requireProject("lib/auth/login-next.ts");
  const page = createLoginNextModule("app/login/page.tsx", { "@/app/login/login-form": { LoginForm: "LoginForm" } });
  for (const candidate of ["/?tab=analytics", "/?tab=database&memo=100%25#entries", "/\\evil.invalid", "/?q=%255c", "/login?next=/", ["/?tab=electric", "//evil.invalid"]]) {
    const rendered = await page.default({ searchParams: Promise.resolve({ next: candidate }) });
    const expected = normalizeLoginNextPath(candidate);
    assert.equal(rendered.props.nextPath, expected);
    const hooks = [];
    let index = 0;
    const assigned = [];
    let succeeds = true;
    const client = createLoginNextModule("app/login/login-form.tsx", {
      react: { useState: (initial) => { const slot = index++; if (!(slot in hooks)) hooks[slot] = initial; return [hooks[slot], (next) => { hooks[slot] = next; }]; } },
      "lucide-react": { LockKeyhole: "svg" }, "@/components/ui/action-button": { ActionButton: "button" }, "@/components/ui/status-message": { StatusMessage: "div" },
    }, { window: { location: { assign: (target) => assigned.push(target) } }, fetch: async () => ({ ok: succeeds, json: async () => succeeds ? { ok: true } : { error: "Synthetic login failure" } }) });
    const render = (nextPath) => { index = 0; return client.LoginForm({ configError: false, nextPath }).props.children.props.children; };
    render(rendered.props.nextPath).props.children[1].props.children[1].props.onChange({ target: { value: "synthetic-test-password" } });
    await render(rendered.props.nextPath).props.onSubmit({ preventDefault() {} });
    assert.deepEqual(assigned, [expected]);
    await render("/\\evil.invalid").props.onSubmit({ preventDefault() {} });
    assert.equal(assigned.at(-1), "/", "client revalidates even a tampered prop");
    succeeds = false;
    const count = assigned.length;
    await render(rendered.props.nextPath).props.onSubmit({ preventDefault() {} });
    assert.equal(assigned.length, count, "failed login never navigates");
  }
});

test("proxy generates only normalized app next paths and keeps protected API failures unchanged", async () => {
  const handler = createLoginNextModule("proxy.ts", {
    "next/server": { NextResponse: { next: () => ({ kind: "next" }), redirect: (url) => ({ location: url.toString() }), json: (body, options) => ({ body, ...options }) } },
    "@/lib/auth/session": { SESSION_COOKIE_NAME: "synthetic", validateSessionToken: async () => false },
  }, { process: { env: { NODE_ENV: "production", APP_ACCESS_PASSWORD: "synthetic", APP_SESSION_SECRET: "synthetic" } } });
  for (const [path, expected] of [["/?tab=database&memo=100%25", "/?tab=database&memo=100%25"], ["/private?tab=analytics", "/"]]) {
    const nextUrl = new URL(path, "https://app.example");
    nextUrl.clone = () => new URL(nextUrl);
    const response = await handler.proxy({ nextUrl, cookies: { get: () => undefined } });
    const login = new URL(response.location);
    assert.equal(login.origin, "https://app.example");
    assert.equal(login.pathname, "/login");
    assert.equal(login.searchParams.get("next"), expected);
  }
  const response = await handler.proxy({ method: "GET", url: "https://app.example/api/transactions", headers: new Headers(), nextUrl: new URL("https://app.example/api/transactions"), cookies: { get: () => undefined } });
  assert.equal(response.status, 401);
  assert.equal(response.headers["Cache-Control"], "no-store");
});

test("monthly hidden retry restores fresh data without leaving refreshing pending", async () => {
  let resolveRetry;
  const harness = createMonthlyQueryHarness(async (_url, _settings, call) => call === 1
    ? monthlyResponse(monthlyPayload([monthlyTransaction]))
    : new Promise((resolve) => { resolveRetry = resolve; }));
  harness.render(analyticsQueryOptions());
  await flushLogout();
  const retry = harness.render().retry();
  await flushLogout();
  assert.equal(harness.render().refreshing, true);
  harness.hide();
  assert.equal(harness.requests[1].signal.aborted, true);
  harness.render();
  await flushLogout();
  const resumed = harness.render();
  assert.equal(resumed.refreshing, false);
  assert.equal(resumed.loading, false);
  assert.equal(resumed.hasData, true);
  assert.equal(harness.requests.length, 2, "fresh cache does not issue a hidden or duplicate read");
  resolveRetry(monthlyResponse(monthlyPayload()));
  await retry;
  assert.equal(harness.render().transactions.length, 1, "late cancelled snapshot cannot erase confirmed data");
  assert.equal(harness.timers.size, 0);
  harness.unmount();
});

test("exchange provider merges only in-flight reads and recovers after success and rejection", async () => {
  const pending = [];
  const context = vm.createContext({ exports: {}, fetch: () => new Promise((resolve, reject) => pending.push({ resolve, reject })) });
  vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(rootDir, "lib/fx/api-provider.ts"), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }, fileName: "api-provider.ts",
  }).outputText, context);
  const provider = context.exports.apiExchangeRateProvider;
  const first = provider.getExchangeRates(), shared = provider.getVndKrwRate();
  assert.equal(pending.length, 1);
  pending[0].resolve(monthlyResponse({ vndToKrw: "0.055", status: "정상", usdToKrw: "1400", usdStatus: "정상" }));
  assert.equal((await first).usdToKrw, "1400");
  assert.equal((await shared).vndToKrw, "0.055");
  const failed = provider.getExchangeRates(), failedShared = provider.getVndKrwRate();
  const failureChecks = [assert.rejects(failed), assert.rejects(failedShared)];
  assert.equal(pending.length, 2, "settled values are not cached by this provider");
  pending[1].resolve(monthlyResponse({ error: "Synthetic unauthorized" }, 401));
  await Promise.all(failureChecks);
  const recovered = provider.getExchangeRates();
  assert.equal(pending.length, 3, "a failed shared request cannot poison future attempts");
  pending[2].resolve(monthlyResponse({ vndToKrw: "0.056", status: "정상" }));
  assert.equal((await recovered).vndToKrw, "0.056");
});

test("calculator uses the selected currency for linked inputs and gain/loss", () => {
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
  vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(rootDir, "components/forms/use-exchange-calculator.ts"), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }, fileName: "use-exchange-calculator.ts",
  }).outputText, context);
  const render = () => { index = 0; const value = context.exports.useExchangeCalculator(); effects.splice(0).forEach((effect) => effect()); return value; };
  let value = render();
  value.handleCurrentRateChange("7.2");
  value.handleExpectedRateChange("");
  value.handleSelectedChange("100.50");
  value.handleFxAmountChange("100.50");
  value = render();
  assert.equal(value.currentRate, "7.2");
  assert.equal(value.expectedRate, "", "an intentional empty field must remain empty");
  assert.equal(value.selectedCurrency, "PHP");
  assert.equal(value.displaySelectedRate, "25.30");
  assert.equal(value.displayUsdRate, "1,420.50");
  assert.equal(value.formattedAmountSelected, "100.50");
  assert.equal(value.formattedAmountKrw, "2,543");
  assert.equal(value.formattedFxAmount, "100.50");
  assert.equal(value.exchangeGainLoss.type, "neutral");
  assert.equal(value.selectedRateStatus, "정상");
});

test("proxy checks mutation origins before public paths and development auth bypass", async () => {
  for (const env of [{ NODE_ENV: "production" }, { NODE_ENV: "development" }]) {
    const handler = createLoginNextModule("proxy.ts", {
      "next/server": { NextResponse: { next: () => ({ kind: "next" }), json: (body, options) => ({ body, ...options }) } },
      "@/lib/auth/session": { SESSION_COOKIE_NAME: "synthetic", validateSessionToken: async () => { throw new Error("Origin rejection must precede session validation"); } },
    }, { process: { env } });
    for (const path of ["/api/login", "/api/logout", "/api/transactions", "/api/probe.js"]) {
      const url = `https://app.example${path}`;
      const response = await handler.proxy({ method: "POST", url, headers: new Headers({ Origin: "https://foreign.example" }), nextUrl: new URL(url) });
      assert.equal(response.status, 403);
      assert.equal(response.headers["Cache-Control"], "no-store");
    }
  }
});

test("mutation origin boundary preserves same-origin and origin-less callers", () => {
  const { isAllowedRequestOrigin } = requireProject("lib/auth/request-origin.ts");
  for (const method of ["POST", "PUT", "PATCH", "DELETE", "CUSTOM"]) {
    for (const headers of [{}, { Origin: "https://app.example.com" }, { Origin: "https://app.example.com", "Sec-Fetch-Site": "same-origin" }, { "Sec-Fetch-Site": "none" }]) {
      assert.equal(isAllowedRequestOrigin({ method, url: "https://app.example.com/api/logout", headers: new Headers(headers) }), true);
    }
    for (const site of ["cross-site", "same-site"]) {
      for (const origin of [null, "https://app.example.com"]) {
        const headers = new Headers({ "Sec-Fetch-Site": site });
        if (origin) headers.set("Origin", origin);
        assert.equal(isAllowedRequestOrigin({ method, url: "https://app.example.com/api/login", headers }), false);
      }
    }
  }
});

test("mutation origin boundary rejects foreign and malformed origins", () => {
  const { isAllowedRequestOrigin } = requireProject("lib/auth/request-origin.ts");
  for (const origin of ["null", "", "https://evil.example.com", "https://app.example.com.evil.test", "http://app.example.com", "https://app.example.com:444", "https://app.example.com/", "https://app.example.com/path", "https://user@app.example.com", "https://app.example.com?x=1", "https://app.example.com#hash", "https://app.example.com https://evil.test", "file:///app.example.com", "https://app.example.com\\evil"]) {
    assert.equal(isAllowedRequestOrigin({ method: "POST", url: "https://app.example.com/api/login", headers: new Headers({ Origin: origin }) }), false, origin);
  }
});

test("mutation origin boundary uses Host and runtime URL protocol without reading forwarded headers", () => {
  const { isAllowedRequestOrigin } = requireProject("lib/auth/request-origin.ts");
  const check = (origin, host, extra = {}, url = "https://internal.example.com/api/login") => isAllowedRequestOrigin({ method: "POST", url, headers: new Headers({ Origin: origin, Host: host, ...extra }) });
  assert.equal(check("https://app.example.com", "app.example.com"), true);
  assert.equal(check("https://app.example.com", "APP.EXAMPLE.COM:443"), true);
  assert.equal(check("https://app.example.com", "internal.example.com", { "X-Forwarded-Host": "app.example.com" }), false);
  assert.equal(check("https://app.example.com", "app.example.com", { "X-Forwarded-Proto": "https" }, "http://internal.example.com/api/login"), false);
  assert.equal(check("http://localhost:3210", "localhost:3210", {}, "http://127.0.0.1:3210/api/login"), true);
  assert.equal(check("http://[::1]:3210", "[::1]:3210", {}, "http://127.0.0.1:3210/api/login"), true);
  for (const host of ["", "app.example.com/", "user@app.example.com", "app.example.com,evil.test", "app.example.com?x=1", "app.example.com#hash", "app.example.com\\evil", "app.example.com:bad"]) {
    assert.equal(check("https://app.example.com", host), false, host);
  }
});

test("safe methods retain authentication policy independently of origin metadata", () => {
  const { isAllowedRequestOrigin } = requireProject("lib/auth/request-origin.ts");
  for (const method of ["GET", "HEAD", "OPTIONS"]) {
    assert.equal(isAllowedRequestOrigin({ method, url: "https://app.example.com/api/search", headers: new Headers({ Origin: "https://evil.test", "Sec-Fetch-Site": "cross-site" }) }), true);
  }
});

test("pull refresh separates horizontal/upward movement and requires a deliberate release distance", () => {
  const { measureRefreshPull, PULL_REFRESH_THRESHOLD } = requireProject("lib/pwa/pull-refresh.ts");
  assert.equal(measureRefreshPull(0, 5).distance, 0);
  assert.equal(measureRefreshPull(0, 9).distance, 0);
  assert.equal(measureRefreshPull(50, 30).cancelled, true);
  assert.equal(measureRefreshPull(0, -20).cancelled, true);
  assert.ok(measureRefreshPull(3, 100).distance < PULL_REFRESH_THRESHOLD);
  assert.ok(measureRefreshPull(3, 150).distance >= PULL_REFRESH_THRESHOLD);
  const longPull = measureRefreshPull(0, 1000).distance;
  assert.ok(longPull > 110 && longPull <= 120);
  assert.ok(measureRefreshPull(0, 200).distance > measureRefreshPull(0, 150).distance);
  assert.ok(measureRefreshPull(0, 200).distance - measureRefreshPull(0, 150).distance
    > measureRefreshPull(0, 1000).distance - measureRefreshPull(0, 950).distance);
});

test("pull refresh keeps Safari tabs native while standalone and other browsers use the guarded app gesture", () => {
  const { getPullRefreshMode } = requireProject("lib/pwa/pull-refresh.ts");
  const safari = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";
  assert.equal(getPullRefreshMode(safari, 5, false), "native-safari");
  assert.equal(getPullRefreshMode(safari, 5, true), "custom");
  assert.equal(getPullRefreshMode(safari.replace("Version/18.0", "CriOS/130"), 5, false), "custom");
  assert.equal(getPullRefreshMode("Macintosh AppleWebKit Version/18 Safari", 5, false), "native-safari");
  assert.equal(getPullRefreshMode("Macintosh AppleWebKit Version/18 Safari", 0, false), "custom");
  assert.equal(getPullRefreshMode("Android Chrome Safari", 5, false), "custom");
});

test("pull refresh keeps screen and drafts on offline, busy, failed and cancelled refreshes", async () => {
  const { refreshPageSafely } = requireProject("lib/pwa/pull-refresh.ts");
  let probes = 0, reloads = 0, confirms = 0;
  const deps = { online: () => true, busy: () => false, dirty: () => false, confirmDiscard: () => { confirms++; return false; }, probe: async () => { probes++; return true; }, reload: () => { reloads++; } };
  assert.equal(await refreshPageSafely({ ...deps, online: () => false }), "offline");
  assert.equal(await refreshPageSafely({ ...deps, busy: () => true }), "busy");
  assert.equal(probes, 0);
  assert.equal(await refreshPageSafely({ ...deps, probe: async () => false }), "error");
  assert.equal(await refreshPageSafely({ ...deps, probe: async () => { throw new Error("network"); } }), "error");
  assert.equal(await refreshPageSafely({ ...deps, dirty: () => true }), "cancelled");
  assert.equal(reloads, 0); assert.equal(confirms, 1);
  assert.equal(await refreshPageSafely(deps), "reloading");
  assert.equal(reloads, 1);
  assert.equal(await refreshPageSafely({ ...deps, dirty: () => true, confirmDiscard: () => true }), "reloading");
  assert.equal(reloads, 2);
});

test("pull refresh rechecks edits, saving and connectivity begun during its network probe", async () => {
  const { refreshPageSafely } = requireProject("lib/pwa/pull-refresh.ts");
  let reloads = 0;
  for (const next of ["offline", "busy", "dirty"]) {
    let checked = false;
    const outcome = await refreshPageSafely({ online: () => !(checked && next === "offline"), busy: () => checked && next === "busy", dirty: () => checked && next === "dirty", confirmDiscard: () => false, probe: async () => { checked = true; return true; }, reload: () => { reloads++; } });
    assert.equal(outcome, next === "dirty" ? "cancelled" : next);
  }
  assert.equal(reloads, 0);
});

test("bank notification fills amount, date and memo for SOL VN card approvals and withdrawals", () => {
  const { parseBankNotification } = requireProject("lib/bank-notification/parse.ts");
  const at = "2026-11-03T13:20:00+07:00";
  const card = (text, amountVnd, memo) =>
    assert.deepEqual(parseBankNotification(text, at), { status: "accepted", kind: "card_approval", amountVnd, spentOn: "2026-11-03", memo, ruleText: memo });
  // 계좌 출금 ruleText: 금액 뒤 문구에서 잔액 안내를 뺀 부분 (Task 77)
  const withdrawal = (text, amountVnd, ruleText) =>
    assert.deepEqual(parseBankNotification(text, at), { status: "accepted", kind: "account_withdrawal", amountVnd, spentOn: "2026-11-03", memo: "", ruleText });

  card("Debit정상승인 SAMPLE USER님(**01) 03-11-2026/09:04/120,000/SAMPLE COFFEE SHOP,출금가능금액 700,000(VND)", "120000", "SAMPLE COFFEE SHOP");
  card("Debit정상승인 SAMPLE USER님(**01) 02-11-2026/11:47/136,400/VNPAY*SAMPLEMART,출금가능금액 400,000(VND)", "136400", "VNPAY*SAMPLEMART");
  card("Debit정상승인 SAMPLE USER님(**02) 02-11-2026/01:42/6,000/METRO LINE,출금가능금액 5,000,000(VND)", "6000", "METRO LINE");
  card("Debit정상승인 SAMPLE USER님(**01) 03-11-2026/13:08/80,000/SAMPLE PET CLINIC,출금가능금액 600,000(VND)", "80000", "SAMPLE PET CLINIC");
  card("Debit정상승인 SAMPLE USER님(**01) 03-11-2026/13:17/154,800/SAMPLE FOOD MARKET,출금가능금액 450,000(VND)", "154800", "SAMPLE FOOD MARKET");
  withdrawal("계좌번호 **1234 출금- VND 92,000. 사용 가능한 잔액. VND 4,900,000. SAMPLETXREF000000001", "92000", "SAMPLETXREF000000001");
  withdrawal("계좌번호 **1234 출금- VND 259,500. 사용 가능한 잔액. VND 2,000,000.\n  REF001", "259500", "REF001");

  // 줄바꿈·연속 공백, 참조코드 없음, 가맹점 이름 안의 쉼표·슬래시
  card("  Debit정상승인 SAMPLE USER님(**01)\n03-11-2026/13:17/154,800/SAMPLE  FOOD\nMARKET,출금가능금액\n450,000(VND)  ", "154800", "SAMPLE FOOD MARKET");
  withdrawal("계좌번호 **1234 출금- VND 1,000,000. 사용 가능한 잔액. VND 5,000.", "1000000", "");
  // 이체 설명이 여러 단어여도 앞부분 금액만 읽고 메모는 비운다 (Task 76)
  withdrawal("계좌번호 **1234 출금- VND 100,000. 사용 가능한 잔액. VND 1,500,000. SAMPLE USER TRANSFER", "100000", "SAMPLE USER TRANSFER");
  withdrawal("계좌번호 **1234 출금- VND 50,000. 사용 가능한 잔액. VND 1,000. 월세 11월분 (집주인)", "50000", "월세 11월분 (집주인)");
  withdrawal("계좌번호 **1234 출금- VND 25,000.", "25000", "");
  // 잔액 안내가 없거나 다른 순서면 금액 뒤 문구 전체가 대상이다
  withdrawal("계좌번호 **1234 출금- VND 30,000. SAMPLE USER TRANSFER", "30000", "SAMPLE USER TRANSFER");
  card("Debit정상승인 SAMPLE USER님(**01) 03-11-2026/13:17/50,000/A/B, C,출금가능금액 1,000(VND)", "50000", "A/B, C");
});

test("bank notification ignores cancellations and deposits and never guesses unknown amounts", () => {
  const { parseBankNotification } = requireProject("lib/bank-notification/parse.ts");
  const at = "2026-11-03T13:20:00+07:00";

  assert.deepEqual(parseBankNotification("Debit승인취소 SAMPLE USER님(**01) 02-11-2026/12:26/31,000/.OP*Sample Ride,계좌잔액 350,000(VND)", at), { status: "ignored", kind: "card_cancellation" });
  assert.deepEqual(parseBankNotification("계좌번호 **1234 입금 + VND 600,000. 사용 가능한 잔액. VND 800,000.", at), { status: "ignored", kind: "account_deposit" });

  for (const text of [
    "Debit정상승인 SAMPLE USER님(**01) 03-11-2026/13:17/0/SHOP,출금가능금액 1,000(VND)",
    "Debit정상승인 SAMPLE USER님(**01) 03-11-2026/13:17/15,48,00/SHOP,출금가능금액 1,000(VND)",
    "Debit정상승인 SAMPLE USER님(**01) 03-11-2026/13:17/154800.5/SHOP,출금가능금액 1,000(VND)",
    "Debit정상승인 SAMPLE USER님(**01) 03-11-2026/13:17/154,800/ ,출금가능금액 1,000(VND)",
    "Debit정상승인 SAMPLE USER님(**01) 03-11-2026/13:17/154,800/SHOP,출금가능금액 1,000(USD)",
    "계좌번호 **1234 출금- VND 0. 사용 가능한 잔액. VND 1,000.",
    "계좌번호 **1234 출금- USD 92. 사용 가능한 잔액. USD 1,000.",
    "계좌번호 **1234 출금- VND 100,0000. 사용 가능한 잔액. VND 1,000.",
    "계좌번호 **1234 출금- VND 100,000 SAMPLE USER TRANSFER",
    "계좌번호 **1234 출금- VND 100,000.5. 사용 가능한 잔액. VND 1,000.",
    "[SOL] 이벤트 안내: 지금 가입하면 10,000 VND 적립!",
    "Credit Notice VND 600,000",
  ]) {
    assert.deepEqual(parseBankNotification(text, at), { status: "unparsed" }, text);
  }
});

test("bank notification spending date follows the received time in Vietnam and rejects bad input", () => {
  const { parseBankNotification, toVietnamDate } = requireProject("lib/bank-notification/parse.ts");
  const text = "계좌번호 **1234 출금- VND 92,000. 사용 가능한 잔액. VND 4,900,000.";

  // 카드 본문의 날짜(02-11)가 아니라 수신 시각 기준
  assert.equal(parseBankNotification("Debit정상승인 SAMPLE USER님(**02) 02-11-2026/23:59/6,000/METRO LINE,출금가능금액 1,000(VND)", "2026-11-03T00:01:00+07:00").spentOn, "2026-11-03");
  assert.equal(toVietnamDate("2026-11-02T16:59:59Z"), "2026-11-02");
  assert.equal(toVietnamDate("2026-11-02T17:00:00Z"), "2026-11-03");
  assert.equal(toVietnamDate("2026-11-03T08:30:00+09:00"), "2026-11-03");
  assert.equal(toVietnamDate("2026-12-31T23:30:00+07:00"), "2026-12-31");
  assert.equal(toVietnamDate("2026-11-03T13:20:00.123+07:00"), "2026-11-03");

  for (const receivedAt of [undefined, null, 1762150800000, "", "2026-11-03", "2026-11-03T13:20:00", "2026-02-31T10:00:00+07:00", "2026-11-03T24:00:00+07:00", "03-11-2026 13:20"]) {
    assert.deepEqual(parseBankNotification(text, receivedAt), { status: "invalid", reason: "received_at" }, String(receivedAt));
  }

  for (const body of [undefined, null, 42, "", "   \n "]) {
    assert.deepEqual(parseBankNotification(body, "2026-11-03T13:20:00+07:00"), { status: "invalid", reason: "text" });
  }
});

// 분류 대기(Task 49) route를 가짜 Supabase로 직접 호출한다. 호출한 메서드와 인자를 기록한다.
function createRecordingSupabase(results) {
  const calls = [];
  const client = {
    from(table) {
      const call = { table, ops: [] };
      calls.push(call);
      const query = new Proxy({}, {
        get(_target, prop) {
          if (prop === "then") {
            const result = results.shift() ?? { data: null, error: null };
            return (resolve, reject) => Promise.resolve(result).then(resolve, reject);
          }
          return (...args) => {
            call.ops.push([prop, ...args]);
            return query;
          };
        },
      });
      return query;
    },
  };
  return { calls, client };
}

async function invokeWithSupabase(results, run) {
  const supabaseModule = requireProject("lib/supabase/server.ts");
  const originalGetClient = supabaseModule.getSupabaseAdminClient;
  const originalConsoleError = console.error;
  const recorder = createRecordingSupabase(results);
  try {
    supabaseModule.getSupabaseAdminClient = () => recorder.client;
    console.error = () => {};
    const response = await run();
    return { status: response.status, payload: await response.json(), calls: recorder.calls };
  } finally {
    supabaseModule.getSupabaseAdminClient = originalGetClient;
    console.error = originalConsoleError;
  }
}

const BANK_ID = "3097939d-f7ea-4a5a-bd99-180abae53341";
const CLIENT_TX_ID = "11111111-1111-4111-8111-111111111111";
const bankDraft = (extra = {}) => ({
  clientTransactionId: CLIENT_TX_ID,
  spentDate: "2026-11-03",
  category: "식비",
  amountVnd: "22000",
  amountKrw: "1210",
  inputCurrency: "VND",
  inputAmount: "22000",
  inputToKrw: "0.055",
  vndToKrw: "0.055",
  exchangeRateStatus: "정상",
  memo: "Shopee",
  bankNotificationId: BANK_ID,
  ...extra,
});

function postTransaction(body) {
  const { POST } = requireProject("app/api/transactions/route.ts");
  return POST(new Request("http://localhost/api/transactions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }));
}

test("saving a transaction from a bank notification links it and maps a non-pending notification to 409", async () => {
  const savedRow = { id: CLIENT_TX_ID, spent_date: "2026-11-03" };
  const saved = await invokeWithSupabase([{ data: savedRow, error: null }], () => postTransaction(bankDraft()));
  assert.equal(saved.status, 201);
  const insert = saved.calls[0].ops.find(([op]) => op === "insert")[1];
  assert.equal(insert.bank_notification_id, BANK_ID);
  assert.equal(insert.input_currency, "VND");
  assert.equal(insert.amount_vnd, "22000");

  const plain = await invokeWithSupabase([{ data: savedRow, error: null }], () => postTransaction(bankDraft({ bankNotificationId: undefined })));
  assert.equal(plain.status, 201);
  assert.equal("bank_notification_id" in plain.calls[0].ops.find(([op]) => op === "insert")[1], false, "ordinary saves must not touch the link column");

  const notPending = await invokeWithSupabase(
    [{ data: null, error: { code: "P0001", message: "Bank notification is not pending" } }],
    () => postTransaction(bankDraft()),
  );
  assert.equal(notPending.status, 409);
  assert.equal(notPending.payload.code, "BANK_NOTIFICATION_NOT_PENDING");

  const missing = await invokeWithSupabase(
    [{ data: null, error: { code: "23503", message: "insert or update on table \"transactions\" violates foreign key constraint \"transactions_bank_notification_id_fkey\"" } }],
    () => postTransaction(bankDraft()),
  );
  assert.equal(missing.status, 409);

  // 다른 거래가 이미 이 알림에 연결됨: 같은 ID 거래가 없으므로 성공으로 꾸미지 않는다.
  const linkedElsewhere = await invokeWithSupabase(
    [{ data: null, error: { code: "23505", message: "duplicate key value violates unique constraint \"transactions_bank_notification_id_key\"" } }, { data: null, error: null }],
    () => postTransaction(bankDraft()),
  );
  assert.equal(linkedElsewhere.status, 409);
  assert.equal(linkedElsewhere.payload.code, "BANK_NOTIFICATION_NOT_PENDING");

  // 같은 요청의 재전송: 이미 저장된 같은 ID 거래를 돌려준다.
  const retried = await invokeWithSupabase(
    [{ data: null, error: { code: "23505", message: "duplicate key value violates unique constraint \"transactions_pkey\"" } }, { data: savedRow, error: null }],
    () => postTransaction(bankDraft()),
  );
  assert.equal(retried.status, 200);
  assert.equal(retried.payload.transaction.id, CLIENT_TX_ID);

  const otherTrigger = await invokeWithSupabase(
    [{ data: null, error: { code: "P0001", message: "Something else" } }],
    () => postTransaction(bankDraft()),
  );
  assert.equal(otherTrigger.status, 500, "unrelated database errors stay server errors");

  const badId = await invokeWithSupabase([], () => postTransaction(bankDraft({ bankNotificationId: "not-a-uuid" })));
  assert.equal(badId.status, 400);
  assert.equal(badId.payload.error, "알림 식별자를 확인해 주세요.");
  assert.equal(badId.calls.length, 0);
});

function postOfflineSync(body) {
  const { POST } = requireProject("app/api/transactions/offline-sync/route.ts");
  return POST(new Request("http://localhost/api/transactions/offline-sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }));
}

test("Task 86: transaction save, edit and offline-sync APIs use the transaction record rules", async () => {
  const {
    TRANSACTION_RECORD_SELECT,
    buildTransactionRecordAmounts,
    toTransactionInsertRow,
  } = requireProject("lib/transactions/transaction-record.ts");
  const plainDraft = bankDraft({ bankNotificationId: undefined });

  // 저장(POST): insert 행과 select가 module과 같다.
  const saved = await invokeWithSupabase([{ data: { id: CLIENT_TX_ID }, error: null }], () => postTransaction(plainDraft));
  assert.equal(saved.status, 201);
  const savedOps = saved.calls[0].ops;
  assert.deepEqual(savedOps.find(([op]) => op === "insert")[1], toTransactionInsertRow(plainDraft));
  assert.equal(savedOps.find(([op]) => op === "select")[1], TRANSACTION_RECORD_SELECT);

  // 결정 1: 정수 금액은 18자리까지, 앞자리 0 불허. DB에 닿기 전에 400.
  const postRejects = [
    [{ amountVnd: "1".repeat(19) }, "VND 금액을 확인해 주세요."],
    [{ amountVnd: "022000" }, "VND 금액을 확인해 주세요."],
    [{ amountKrw: "1".repeat(19) }, "KRW 금액을 확인해 주세요."],
    // 결정 2: 반올림해 0원이 되는 금액은 저장하지 않는다(module은 null, 서버는 400).
    [{ amountVnd: "1", amountKrw: "0", inputAmount: "1" }, "KRW 금액을 확인해 주세요."],
    // 결정 3: 환율은 공백 불허·소수 8자리까지.
    [{ inputToKrw: " 0.055" }, "입력 통화 환율을 확인해 주세요."],
    [{ vndToKrw: "0.123456789" }, "환율을 확인해 주세요."],
  ];
  for (const [extra, message] of postRejects) {
    const rejected = await invokeWithSupabase([], () => postTransaction(bankDraft({ bankNotificationId: undefined, ...extra })));
    assert.equal(rejected.status, 400, JSON.stringify(extra));
    assert.equal(rejected.payload.error, message, JSON.stringify(extra));
    assert.equal(rejected.calls.length, 0, "rejected before the database");
  }
  assert.equal(buildTransactionRecordAmounts({ inputCurrency: "VND", inputAmount: "1", inputToKrw: "0.055", vndToKrw: "0.055" }), null);

  // 수정(PATCH): 옛 VND 거래는 resolveStoredInputToKrw 대체값(vnd_to_krw)을 저장한다.
  const editBody = { spentDate: "2026-11-03", category: "식비", amountVnd: "22000", amountKrw: "1210", inputCurrency: "VND", inputAmount: "22000", memo: null };
  const edited = await invokeWithSupabase(
    [{ data: { vnd_to_krw: "0.055", input_currency: null, input_to_krw: null }, error: null }, { data: { id: CLIENT_TX_ID }, error: null }],
    () => patchTransaction(editBody),
  );
  assert.equal(edited.status, 200);
  const editOps = edited.calls[1].ops;
  assert.equal(editOps.find(([op]) => op === "update")[1].input_to_krw, "0.055");
  assert.equal(editOps.find(([op]) => op === "select")[1], TRANSACTION_RECORD_SELECT);

  const editTooLong = await invokeWithSupabase([], () => patchTransaction({ ...editBody, amountVnd: "1".repeat(19) }));
  assert.equal(editTooLong.status, 400);
  assert.equal(editTooLong.payload.error, "VND 금액을 확인해 주세요.");
  assert.equal(editTooLong.calls.length, 0);

  // 오프라인 동기화: insert 행이 module 변환 결과와 같고, 0원 금액은 400.
  const rates = { VND: "0.05463", USD: "1400" };
  const queued = {
    clientTransactionId: "2e5c5470-a194-4a70-98cf-9a38d253c2c3",
    spentDate: "2026-07-11", category: "식비", inputCurrency: "USD", inputAmount: "10.5", memo: null, queuedAt: "2026-07-11T10:00:00.000Z",
  };
  const synced = await withExchangeRates(rates, () => invokeWithSupabase([{ data: null, error: null }, { data: null, error: null }], () => postOfflineSync(queued)));
  assert.equal(synced.status, 201);
  assert.deepEqual(synced.calls[1].ops.find(([op]) => op === "insert")[1], {
    id: queued.clientTransactionId, user_id: null, spent_date: "2026-07-11", category: "식비",
    amount_vnd: "269083", amount_krw: "14700", input_currency: "USD", input_amount: "10.5",
    input_to_krw: "1400", vnd_to_krw: "0.05463", exchange_rate_status: "정상", memo: null,
  });

  const tooSmall = await withExchangeRates({ VND: "0.0001", USD: "1400" }, () => invokeWithSupabase(
    [{ data: null, error: null }],
    () => postOfflineSync({ ...queued, inputCurrency: "VND", inputAmount: "1" }),
  ));
  assert.equal(tooSmall.status, 400);
  assert.equal(tooSmall.calls.length, 1, "only the existing-row lookup, no insert");
});

// 화면 쓰기 경로 module(Task 90·92)을 테스트 context 안에서 불러온다. fetch·캐시를 hook harness와 같은 가짜로 쓴다.
// lib/client/의 공용 요청 module(api-request)도 같은 가짜 fetch로 불러온다.
function loadClientWriteModule(file, { fetch, cache }) {
  const loaded = new Map();
  const load = (modulePath) => {
    if (loaded.has(modulePath)) return loaded.get(modulePath);
    const context = vm.createContext({
      exports: {},
      fetch,
      URLSearchParams,
      FormData,
      Blob,
      require: (request) => {
        if (request.includes("transaction-cache")) {
          return { applyTransactionToCache: (row) => cache.applied.push(row), invalidateMonthlyTransactionsCache: () => { cache.invalidated += 1; } };
        }
        if (request === "@/lib/client/api-request") return load("lib/client/api-request.ts");
        return requireProject(request.slice(2));
      },
    });
    vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(rootDir, modulePath), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }, fileName: path.basename(modulePath),
    }).outputText, context);
    loaded.set(modulePath, context.exports);
    return context.exports;
  };
  return load(file);
}

function loadSaveGatewayModule(fakes) {
  return loadClientWriteModule("lib/client/transaction-save-gateway.ts", fakes);
}

function createTransactionEditHarness({ fetchResponse }) {
  const hooks = [];
  let index = 0;
  const cache = { applied: [], invalidated: 0 };
  const requests = [];
  const gateway = loadSaveGatewayModule({
    cache,
    fetch: async (url, init) => { requests.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : undefined }); return fetchResponse(requests.length); },
  });
  const context = vm.createContext({
    exports: {},
    require: (request) => {
      if (request.includes("transaction-save-gateway")) return gateway;
      if (request === "react") {
        return {
          useState: (initial) => {
            const slot = index++;
            if (!(slot in hooks)) hooks[slot] = initial;
            return [hooks[slot], (value) => { hooks[slot] = typeof value === "function" ? value(hooks[slot]) : value; }];
          },
        };
      }
      if (request.includes("transaction-cache")) {
        return { applyTransactionToCache: (row) => cache.applied.push(row), invalidateMonthlyTransactionsCache: () => { cache.invalidated += 1; } };
      }
      return requireProject(request.slice(2));
    },
  });
  vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(rootDir, "components/transactions/use-transaction-edit.ts"), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }, fileName: "use-transaction-edit.ts",
  }).outputText, context);
  const messages = [];
  const options = { onMessage: (message) => messages.push(message), onSaved: () => messages.push("saved"), onDeleted: () => messages.push("deleted") };
  return {
    cache,
    messages,
    requests,
    render: () => { index = 0; return context.exports.useTransactionEdit(options); },
  };
}

test("Task 87: client saves, quick register and edits use the transaction record rules and keep the cache equal to the DB", async () => {
  const { resolveStoredInputToKrw } = requireProject("lib/transactions/transaction-record.ts");
  const { buildQuickRegisterDraft } = requireProject("lib/bank-notification/quick-register.ts");

  // 수정 후 캐시의 입력 통화 환율 = 수정 API가 DB에 저장하는 값(resolveStoredInputToKrw).
  const base = { id: CLIENT_TX_ID, spentDate: "2026-11-05", category: "식비", amountVnd: "22000", amountKrw: "1210", inputAmount: "22000", vndToKrw: "0.055", memo: null };
  const cases = [
    [{ ...base, inputCurrency: "VND", inputToKrw: null }, "0.055", "old VND row uses vnd_to_krw"],
    [{ ...base, inputCurrency: "KRW", inputAmount: "1210", inputToKrw: undefined }, "1", "old KRW row uses 1"],
    [{ ...base, inputCurrency: "USD", inputAmount: "0.05", amountKrw: "70", inputToKrw: null }, null, "old other-currency row stays empty"],
    [{ ...base, inputCurrency: "VND", inputToKrw: "0.0551" }, "0.0551", "a stored rate is kept"],
  ];
  for (const [transaction, expected, label] of cases) {
    const harness = createTransactionEditHarness({ fetchResponse: () => ({ ok: true, json: async () => ({ transaction: { id: transaction.id } }) }) });
    harness.render().openEdit(transaction);
    await harness.render().saveEdit({
      spentDate: "2026-11-06", category: "생활", inputAmount: transaction.inputAmount, activeCurrency: transaction.inputCurrency,
      memo: "", amountVnd: transaction.amountVnd, amountKrw: transaction.amountKrw,
    });
    assert.equal(harness.requests.length, 1, label);
    assert.equal(harness.requests[0].body.inputToKrw, undefined, "the client still sends no rate on edit");
    assert.equal(harness.cache.applied.length, 1, label);
    assert.equal(harness.cache.applied[0].inputToKrw, expected, label);
    assert.equal(harness.cache.applied[0].inputToKrw, resolveStoredInputToKrw(transaction), label);
  }

  // 알림 바로 등록: 반올림해 0원이 되는 금액은 draft를 만들지 않는다(서버 400 대신 저장하지 않음).
  const tiny = { ...quickNotification, amountVnd: "1" };
  assert.equal(buildQuickRegisterDraft(tiny, { vndToKrw: "0.0056", rateStatus: "정상" }), null);
  assert.equal(buildQuickRegisterDraft(quickNotification, { vndToKrw: "abc", rateStatus: "정상" }), null, "an unusable rate builds no draft");

  // 입력 시트·수정 시트는 module로 금액을 만들고 자체 환율 검사 복사본이 없다.
  const form = fs.readFileSync(path.join(rootDir, "components/forms/use-spending-form.ts"), "utf8");
  assert.match(form, /const amounts = buildTransactionRecordAmounts\(\{/);
  assert.match(form, /if \(!amounts\) \{\s*setSaveState\(\{ type: "error", message: "입력 금액을 확인해 주세요\." \}\);/);
  assert.doesNotMatch(form, /calculateTransactionAmounts/);
  const sheet = fs.readFileSync(path.join(rootDir, "components/transactions/transaction-edit-sheet.tsx"), "utf8");
  assert.doesNotMatch(sheet, /isUsableRate|calculateTransactionAmounts/);
  assert.match(sheet, /resolveStoredInputToKrw\(transaction\)/);
  assert.match(sheet, /buildTransactionRecordAmounts\(\{/);
});

function createSpendingFormHarness({ fetchResponse, online = true, outboxSupported = true, bankNotificationId, savingRates }) {
  const hooks = [];
  let index = 0;
  const pendingEffects = [];
  const sameDeps = (left, right) => left && right && left.length === right.length && left.every((value, offset) => value === right[offset]);
  const requests = [];
  const cache = { applied: [], invalidated: 0 };
  const queued = [];
  const events = [];
  const settings = {
    selectedCurrency: "VND", ratesToKrw: { VND: "0.0056", USD: "1400" }, rateStatus: "정상", loadingSettings: false, refreshingRates: false,
    refreshRatesOnOpen: () => {},
    ratesForSaving: async () => (savingRates === undefined ? { ratesToKrw: settings.ratesToKrw, status: "정상", stale: false } : savingRates),
  };
  const pwa = { isOnline: online, outboxSupported, queueTransaction: async (draft) => { queued.push(draft); } };
  const gateway = loadSaveGatewayModule({
    cache,
    fetch: async (url, init) => { requests.push({ url, body: JSON.parse(init.body) }); return fetchResponse(requests.length); },
  });
  const react = {
    useState: (initial) => {
      const slot = index++;
      if (!(slot in hooks)) hooks[slot] = typeof initial === "function" ? initial() : initial;
      return [hooks[slot], (value) => { hooks[slot] = typeof value === "function" ? value(hooks[slot]) : value; }];
    },
    useRef: (initial) => { const slot = index++; if (!(slot in hooks)) hooks[slot] = { current: initial }; return hooks[slot]; },
    useMemo: (callback) => { index++; return callback(); },
    useEffect: (callback, deps) => {
      const slot = index++;
      if (deps === undefined || !sameDeps(hooks[slot]?.deps, deps)) {
        hooks[slot] = { deps };
        pendingEffects.push(callback);
      }
    },
  };
  const context = vm.createContext({
    exports: {}, crypto: { randomUUID: () => "22222222-2222-4222-8222-222222222222" },
    navigator: { onLine: online },
    require: (request) => {
      if (request.includes("transaction-save-gateway")) return gateway;
      if (request === "react") return react;
      if (request.includes("pwa-provider")) return { usePwa: () => pwa };
      if (request.includes("app-settings-provider")) return { useAppSettings: () => settings };
      return requireProject(request.slice(2));
    },
  });
  vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(rootDir, "components/forms/use-spending-form.ts"), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }, fileName: "use-spending-form.ts",
  }).outputText, context);
  const options = {
    initialSpentDate: "2026-11-06",
    ...(bankNotificationId ? { bankNotificationId, fixedInputCurrency: "VND" } : {}),
    onSaved: (date) => events.push(["saved", date]),
    onQueued: (date) => events.push(["queued", date]),
    onBankNotificationUnavailable: (message) => events.push(["unavailable", message]),
  };
  const render = () => {
    index = 0;
    const value = context.exports.useSpendingForm(options);
    pendingEffects.splice(0).forEach((effect) => effect());
    return value;
  };
  const submit = async (amount) => {
    let form = render();
    form.handleInputChange(amount);
    form = render();
    await form.handleSubmit({ preventDefault() {} });
    return render();
  };
  return { cache, events, queued, requests, submit };
}

const NETWORK_FAILURE = Symbol("network failure");
const respondWith = (response) => () => { if (response === NETWORK_FAILURE) throw new TypeError("Load failed"); return response; };
const jsonResponse = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const htmlResponse = (status) => ({ ok: status >= 200 && status < 300, status, json: async () => { throw new SyntaxError("Unexpected token '<'"); } });

test("Task 90: the sheet, quick register and edit save through one gateway (success, 409, no response, server error)", async () => {
  const UUID = "22222222-2222-4222-8222-222222222222";

  // 입력 시트 — 성공: 서버 id로 캐시에 반영하고 입력값을 비운다.
  let harness = createSpendingFormHarness({ fetchResponse: respondWith(jsonResponse(201, { transaction: { id: "t-1" } })) });
  let form = await harness.submit("22000");
  assert.equal(harness.requests.length, 1);
  assert.equal(harness.requests[0].url, "/api/transactions");
  assert.equal(harness.requests[0].body.clientTransactionId, UUID);
  assert.equal(harness.requests[0].body.amountKrw, "123");
  assert.equal(harness.cache.applied.length, 1);
  assert.equal(harness.cache.applied[0].id, "t-1");
  assert.equal(harness.cache.applied[0].inputToKrw, "0.0056");
  assert.deepEqual(harness.events, [["saved", "2026-11-06"]]);
  assert.equal(form.showSavedPopup, true);
  assert.equal(form.formattedInput, "", "the amount is cleared");

  // 성공(2xx)인데 본문을 읽지 못함 → 저장된 것으로 본다(사용자 결정). 앱이 만든 id로 캐시에 넣어, 다시 눌러 중복 저장하지 않게 한다.
  harness = createSpendingFormHarness({ fetchResponse: respondWith(htmlResponse(201)) });
  form = await harness.submit("22000");
  assert.equal(harness.cache.applied[0].id, UUID);
  assert.deepEqual(harness.events, [["saved", "2026-11-06"]]);
  assert.equal(form.saveState.type, "idle");

  // 응답 없음 → 같은 clientTransactionId로 오프라인 보관함(서버가 이미 저장했어도 동기화에서 중복되지 않는다).
  harness = createSpendingFormHarness({ fetchResponse: respondWith(NETWORK_FAILURE) });
  form = await harness.submit("22000");
  assert.equal(harness.queued.length, 1);
  assert.equal(harness.queued[0].clientTransactionId, harness.requests[0].body.clientTransactionId);
  assert.equal(harness.queued[0].inputAmount, "22000");
  assert.deepEqual(harness.events, [["queued", "2026-11-06"]]);
  assert.equal(form.saveState.type, "success");
  assert.equal(harness.cache.applied.length, 0);

  // 저장 직전 환율을 받지 못함 → 저장 요청 없이 보관함.
  harness = createSpendingFormHarness({ savingRates: null, fetchResponse: respondWith(jsonResponse(201, {})) });
  await harness.submit("22000");
  assert.equal(harness.requests.length, 0);
  assert.equal(harness.queued.length, 1);

  // 응답 없음인데 보관함을 못 씀 → 한국어 문구(사용자 결정, 이전에는 브라우저 영어 오류).
  harness = createSpendingFormHarness({ outboxSupported: false, fetchResponse: respondWith(NETWORK_FAILURE) });
  form = await harness.submit("22000");
  assert.deepEqual({ ...form.saveState }, { type: "error", message: "저장에 실패했습니다." });

  // 서버 오류: 서버 문구를 보여주고 보관함에 넣지 않는다. 본문이 JSON이 아니면 기본 문구.
  for (const [response, message] of [
    [jsonResponse(503, { error: "환율 정보를 확인해 주세요." }), "환율 정보를 확인해 주세요."],
    [htmlResponse(502), "저장에 실패했습니다."],
  ]) {
    harness = createSpendingFormHarness({ fetchResponse: respondWith(response) });
    form = await harness.submit("22000");
    assert.deepEqual({ ...form.saveState }, { type: "error", message });
    assert.equal(harness.queued.length, 0, "a server answer is never queued");
    assert.equal(harness.cache.applied.length + harness.cache.invalidated, 0);
    assert.deepEqual(harness.events, []);
  }

  // 알림으로 연 입력 시트: 409 → 알림 처리 경로, 응답 없음 → 보관함 없이 한국어 문구.
  const BANK = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  harness = createSpendingFormHarness({ bankNotificationId: BANK, fetchResponse: respondWith(jsonResponse(409, { code: "BANK_NOTIFICATION_NOT_PENDING", error: "이미 등록했거나 무시한 알림입니다." })) });
  form = await harness.submit("22000");
  assert.equal(harness.requests[0].body.bankNotificationId, BANK);
  assert.deepEqual(harness.events, [["unavailable", "이미 등록했거나 무시한 알림입니다."]]);
  assert.equal(form.saveState.type, "idle");
  harness = createSpendingFormHarness({ bankNotificationId: BANK, fetchResponse: respondWith(NETWORK_FAILURE) });
  form = await harness.submit("22000");
  assert.equal(harness.queued.length, 0, "notification saves are never queued");
  assert.deepEqual({ ...form.saveState }, { type: "error", message: "저장에 실패했습니다." });

  // 알림 바로 등록: 2xx 본문 없음도 등록 처리(앱 id로 캐시).
  const quick = createQuickRegisterHarness({ fetchResponse: respondWith(htmlResponse(201)) });
  await quick.render().register(quickNotification);
  assert.deepEqual(quick.events, [["registered", quickNotification.id, "2026-11-05"]]);
  assert.equal(quick.cache.applied[0].id, "11111111-1111-4111-8111-111111111111");

  // 수정: 실패는 한국어 문구·시트 유지, 2xx 본문 없음은 저장 처리, 월이 바뀌면 캐시를 비운다.
  const original = { id: CLIENT_TX_ID, spentDate: "2026-11-05", category: "식비", amountVnd: "22000", amountKrw: "1210", inputCurrency: "VND", inputAmount: "22000", inputToKrw: "0.055", vndToKrw: "0.055", memo: null };
  const edit = (spentDate = "2026-11-06") => ({ spentDate, category: "생활", inputAmount: "22000", activeCurrency: "VND", memo: " 점심 ", amountVnd: "22000", amountKrw: "1210" });
  for (const [response, message] of [
    [NETWORK_FAILURE, "수정에 실패했습니다."],
    [htmlResponse(502), "수정에 실패했습니다."],
    [jsonResponse(400, { error: "입력 통화는 수정할 수 없습니다." }), "입력 통화는 수정할 수 없습니다."],
  ]) {
    const editing = createTransactionEditHarness({ fetchResponse: respondWith(response) });
    editing.render().openEdit(original);
    await editing.render().saveEdit(edit());
    assert.deepEqual(editing.messages.filter(Boolean), [message]);
    assert.equal(editing.render().editingTransaction, original, "the sheet stays open");
    assert.equal(editing.cache.applied.length + editing.cache.invalidated, 0);
  }
  let editing = createTransactionEditHarness({ fetchResponse: respondWith(htmlResponse(200)) });
  editing.render().openEdit(original);
  await editing.render().saveEdit(edit());
  assert.equal(editing.requests[0].method, "PATCH");
  assert.equal(editing.requests[0].url, `/api/transactions/${CLIENT_TX_ID}`);
  assert.equal(editing.requests[0].body.memo, "점심");
  assert.deepEqual(editing.messages.filter(Boolean), ["saved"]);
  assert.equal(editing.cache.applied[0].id, CLIENT_TX_ID);
  assert.equal(editing.render().editingTransaction, null);
  editing = createTransactionEditHarness({ fetchResponse: respondWith(jsonResponse(200, { transaction: { id: CLIENT_TX_ID } })) });
  editing.render().openEdit(original);
  await editing.render().saveEdit(edit("2026-12-01"));
  assert.deepEqual([editing.cache.applied.length, editing.cache.invalidated], [0, 1], "a month change clears the cache");

  // 삭제: 성공은 캐시 비우기, 실패는 서버 문구 또는 한국어 문구.
  for (const [response, expected, invalidated] of [
    [jsonResponse(200, { ok: true }), "deleted", 1],
    [jsonResponse(404, { error: "거래를 찾을 수 없습니다." }), "거래를 찾을 수 없습니다.", 0],
    [NETWORK_FAILURE, "삭제에 실패했습니다.", 0],
    [htmlResponse(500), "삭제에 실패했습니다.", 0],
  ]) {
    editing = createTransactionEditHarness({ fetchResponse: respondWith(response) });
    editing.render().openEdit(original);
    await editing.render().deleteEdit();
    assert.equal(editing.requests[0].method, "DELETE");
    assert.deepEqual(editing.messages.filter(Boolean), [expected]);
    assert.equal(editing.cache.invalidated, invalidated);
  }

  // 세 화면에는 API 호출·응답 해석·캐시 반영 복사본이 없다.
  for (const file of ["components/forms/use-spending-form.ts", "components/calendar/use-bank-notification-quick-register.ts", "components/transactions/use-transaction-edit.ts"]) {
    const source = fs.readFileSync(path.join(rootDir, file), "utf8");
    assert.doesNotMatch(source, /\bfetch\(|transaction-cache|BANK_NOTIFICATION_NOT_PENDING|response\.json/, file);
  }
});

test("Task 91: calendar and analytics totals use one display amount module", () => {
  const {
    DISPLAY_AMOUNT_SCALE, compareDisplayAmounts, formatDisplayAmountScaled, parseDisplayAmountScaled, sumDisplayCurrencyAmounts,
  } = requireProject("lib/transactions/display-amount.ts");

  assert.equal(DISPLAY_AMOUNT_SCALE, 10000n);
  for (const [value, scaled] of [["0", 0n], ["22000", 220000000n], ["1234.5", 12345000n], ["0.0001", 1n], ["10.25", 102500n], ["12345678901234567890", 123456789012345678900000n]]) {
    assert.equal(parseDisplayAmountScaled(value), scaled, value);
    assert.equal(formatDisplayAmountScaled(scaled), value, `${value} round trip`);
  }
  // 합계에서 빠지는 값: 음수, 소수 5자리 이상, 쉼표·공백·빈 값·숫자가 아닌 값.
  for (const value of ["-1", "1.23456", "1,000", " 1", "", "abc", "1.", ".5"]) {
    assert.equal(parseDisplayAmountScaled(value), 0n, JSON.stringify(value));
  }
  assert.equal(formatDisplayAmountScaled(10000n), "1", "no trailing zeros");
  assert.equal(formatDisplayAmountScaled(1000n), "0.1");
  assert.equal(sumDisplayCurrencyAmounts(["0.1", "0.2"]), "0.3", "no floating point drift");
  assert.equal(sumDisplayCurrencyAmounts(["1.5", "bad", "2"]), "3.5");
  assert.equal(sumDisplayCurrencyAmounts([]), "0");
  assert.deepEqual([compareDisplayAmounts("10", "9.9999"), compareDisplayAmounts("0.5", "0.50"), compareDisplayAmounts("2", "10")], [1, 0, -1]);

  // 달력·분석 결과가 같은 module을 거친다: 같은 거래의 달력 합계 = 분석 합계 = 분류별 합의 합.
  const { sumTransactions, sumColorBasisAmounts, buildDailyColorAverageBasis, groupTransactionsByDate } = requireProject("lib/calendar/transactions.ts");
  const { summarizeByCategory, sumCurrencyAmounts } = requireProject("lib/analytics/summary.ts");
  const { getDailyAverage } = requireProject("lib/analytics/comparison.ts");
  const row = (id, spentDate, category, inputAmount) => ({
    id, spentDate, category, amountVnd: "0", amountKrw: "0", inputCurrency: "USD", inputAmount, inputToKrw: "1400", vndToKrw: "0.055", memo: null,
  });
  const rows = [row("a", "2026-11-01", "식비", "10.25"), row("b", "2026-11-01", "생활", "0.1"), row("c", "2026-11-02", "식비", "0.2"), row("d", "2026-11-02", "주거", "500")];
  assert.equal(sumTransactions(rows, "USD"), "510.55");
  const summaries = summarizeByCategory(rows, "USD");
  assert.deepEqual(summaries.map(({ category, amount }) => [category, amount]), [["주거", "500"], ["식비", "10.45"], ["생활", "0.1"]]);
  assert.equal(sumCurrencyAmounts(summaries.map((summary) => summary.amount)), sumTransactions(rows, "USD"));
  assert.equal(sumColorBasisAmounts(rows.slice(0, 2), "USD"), "10.35");
  assert.deepEqual({ ...buildDailyColorAverageBasis(groupTransactionsByDate(rows), "USD") }, { total: "10.55", dateCount: 2 }, "주거 is excluded");
  assert.equal(getDailyAverage("10.55", 2, "USD"), "5.28");
  assert.equal(getDailyAverage("0.0003", 1, "CLF"), "0.0003", "a 4-digit currency keeps 4 digits");

  // 복사본이 없다.
  for (const file of ["lib/calendar/transactions.ts", "lib/analytics/summary.ts", "lib/analytics/comparison.ts"]) {
    const source = fs.readFileSync(path.join(rootDir, file), "utf8");
    assert.doesNotMatch(source, /AMOUNT_SCALE = BigInt|function parseAmountScaled|padStart\(4, "0"\)/, file);
  }
});

function createElectricMutationsHarness({ fetchResponse, savingRates }) {
  const hooks = [];
  let index = 0;
  const requests = [];
  const events = [];
  const query = {
    update: (month) => events.push(["update", month.readings.length]),
    reload: async () => { events.push(["reload"]); },
  };
  const gateway = loadClientWriteModule("lib/client/electric-save-gateway.ts", {
    cache: { applied: [], invalidated: 0 },
    fetch: async (url, init) => {
      requests.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : undefined });
      return fetchResponse(requests.length, requests.at(-1));
    },
  });
  const react = {
    useState: (initial) => {
      const slot = index++;
      if (!(slot in hooks)) hooks[slot] = initial;
      return [hooks[slot], (value) => { hooks[slot] = typeof value === "function" ? value(hooks[slot]) : value; }];
    },
    useRef: (initial) => { const slot = index++; if (!(slot in hooks)) hooks[slot] = { current: initial }; return hooks[slot]; },
  };
  const context = vm.createContext({
    exports: {},
    require: (request) => {
      if (request === "react") return react;
      if (request.includes("electric-save-gateway")) return gateway;
      return requireProject(request.slice(2));
    },
  });
  vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(rootDir, "components/electric/use-electric-mutations.ts"), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }, fileName: "use-electric-mutations.ts",
  }).outputText, context);
  const options = {
    electricQuery: query,
    ratesForSaving: async () => (savingRates === undefined ? { ratesToKrw: { VND: "0.0057" }, status: "정상", stale: false } : savingRates),
    onRateSaved: () => events.push(["rateSaved"]),
    onReadingSaved: () => events.push(["readingSaved"]),
    onReadingsChanged: () => events.push(["changed"]),
  };
  const render = () => { index = 0; return context.exports.useElectricMutations(options); };
  return { events, render, requests };
}

test("Task 92: the electric controller saves, replaces, edits, deletes and saves the rate with one response rule", async () => {
  const month = { readings: [{ id: "r1" }], summary: null };
  const reading = { id: "r1", readingDate: "2026-11-05", meterValue: "120" };
  const draft = { readingDate: "2026-11-06", meterValue: "130" };
  const existing = { id: "r0", readingDate: "2026-11-06", meterValue: "125" };
  const reply = (response) => () => (response === NETWORK_FAILURE ? (() => { throw new TypeError("Load failed"); })() : response);

  // 저장 성공: 저장 직전 환율을 함께 보내고, 응답의 월 요약을 화면에 넣고, 입력칸·선택을 비운다.
  let harness = createElectricMutationsHarness({ fetchResponse: reply(jsonResponse(201, month)) });
  await harness.render().saveReading(draft);
  let state = harness.render();
  assert.deepEqual(harness.requests, [{ url: "/api/electric-readings", method: "POST", body: { ...draft, vndToKrw: "0.0057" } }]);
  assert.deepEqual(harness.events, [["readingSaved"], ["changed"], ["update", 1]]);
  assert.equal(state.saveCompleteAction, "saved");
  assert.equal(state.saving, false);

  // 2xx인데 본문을 읽지 못함 → 저장된 것으로 보고 기록을 다시 불러온다(사용자 결정).
  harness = createElectricMutationsHarness({ fetchResponse: reply(htmlResponse(201)) });
  await harness.render().saveReading(draft);
  assert.deepEqual(harness.events, [["readingSaved"], ["changed"], ["reload"]]);
  assert.equal(harness.render().saveCompleteAction, "saved");

  // 저장 직전 환율을 받지 못하면 저장하지 않는다.
  harness = createElectricMutationsHarness({ savingRates: null, fetchResponse: reply(jsonResponse(201, month)) });
  await harness.render().saveReading(draft);
  assert.equal(harness.requests.length, 0);
  assert.deepEqual({ ...harness.render().saveState }, { type: "error", message: "최신 환율을 받지 못했습니다. 잠시 후 다시 저장해 주세요." });

  // 같은 날 기록이 있음(409) → 교체 확인. 확인하면 기존 기록을 지정해 다시 저장하고 "수정 완료".
  const conflict = jsonResponse(409, { code: "ELECTRIC_READING_EXISTS", error: "이미 기록이 있습니다.", existingReading: existing });
  harness = createElectricMutationsHarness({ fetchResponse: (count) => (count === 1 ? conflict : jsonResponse(200, month)) });
  await harness.render().saveReading(draft);
  state = harness.render();
  assert.deepEqual({ ...state.pendingReplacement, existingReading: { ...state.pendingReplacement.existingReading } }, { draft, existingReading: existing });
  assert.equal(state.saveState.type, "idle", "the dialog shows the conflict, not an error line");
  assert.deepEqual(harness.events, []);
  await state.saveReading(state.pendingReplacement.draft, state.pendingReplacement.existingReading);
  state = harness.render();
  assert.deepEqual(harness.requests[1].body.replaceExisting, { id: "r0", meterValue: "125" });
  assert.equal(state.pendingReplacement, null);
  assert.equal(state.saveCompleteAction, "updated");
  // 교체하려는 사이 기존 기록이 또 바뀜 → 다시 확인하라는 문구.
  harness = createElectricMutationsHarness({ fetchResponse: reply(conflict) });
  await harness.render().saveReading(draft, existing);
  assert.deepEqual({ ...harness.render().saveState }, { type: "error", message: "기존 기록이 변경되었습니다. 최신 수치를 다시 확인해 주세요." });
  // 저장 중에는 교체 확인을 닫지 않는다.
  let release;
  harness = createElectricMutationsHarness({ fetchResponse: (count) => (count === 1 ? conflict : new Promise((resolve) => { release = () => resolve(jsonResponse(200, month)); })) });
  await harness.render().saveReading(draft);
  const replacing = harness.render().saveReading(draft, existing);
  harness.render().cancelReplacement();
  assert.ok(harness.render().pendingReplacement, "cancel is ignored while saving");
  harness.render().saveReading(draft);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(harness.requests.length, 2, "a second save while one is pending is ignored");
  release();
  await replacing;

  // 실패: 서버 문구, 읽을 수 없는 오류·응답 없음은 한국어 기본 문구. 입력칸은 그대로.
  for (const [response, message] of [[jsonResponse(400, { error: "이전 기록보다 작습니다." }), "이전 기록보다 작습니다."], [htmlResponse(502), "저장에 실패했습니다."], [NETWORK_FAILURE, "저장에 실패했습니다."]]) {
    harness = createElectricMutationsHarness({ fetchResponse: reply(response) });
    await harness.render().saveReading(draft);
    assert.deepEqual({ ...harness.render().saveState }, { type: "error", message });
    assert.deepEqual(harness.events, []);
  }

  // 수정: 빈 값은 요청 없이 팝업, 날짜 중복·서버 오류·연결 실패도 위쪽 문구가 아니라 수정 팝업.
  harness = createElectricMutationsHarness({ fetchResponse: reply(jsonResponse(200, month)) });
  await harness.render().updateReading(reading, { readingDate: "", meterValue: "130" });
  assert.equal(harness.render().editNotice.description, "일자를 입력해 주세요.");
  await harness.render().updateReading(reading, { readingDate: "2026-11-05", meterValue: "" });
  assert.equal(harness.render().editNotice.description, "계량기 수치를 입력해 주세요.");
  assert.equal(harness.requests.length, 0);
  for (const [response, title, description] of [
    [jsonResponse(409, { code: "ELECTRIC_READING_DATE_EXISTS", error: "x" }), "이미 기록이 존재합니다", "선택한 날짜에 이미 계량기 기록이 있습니다. 날짜를 확인해 주세요."],
    [jsonResponse(400, { error: "이전 기록보다 작습니다." }), "수정할 수 없습니다", "이전 기록보다 작습니다."],
    [NETWORK_FAILURE, "수정할 수 없습니다", "수정에 실패했습니다."],
    [htmlResponse(500), "수정할 수 없습니다", "수정에 실패했습니다."],
  ]) {
    harness = createElectricMutationsHarness({ fetchResponse: reply(response) });
    await harness.render().updateReading(reading, { readingDate: "2026-11-05", meterValue: "121" });
    state = harness.render();
    assert.deepEqual({ ...state.editNotice }, { title, description });
    assert.equal(state.saveState.type, "idle", "edit errors never go only to the top status line");
    assert.equal(state.mutatingId, null);
  }
  harness = createElectricMutationsHarness({ fetchResponse: reply(jsonResponse(200, month)) });
  await harness.render().updateReading(reading, { readingDate: "2026-11-05", meterValue: "121" });
  assert.deepEqual(harness.requests[0], { url: "/api/electric-readings/r1", method: "PATCH", body: { meterValue: "121", readingDate: "2026-11-05" } });
  assert.deepEqual(harness.events, [["changed"], ["update", 1]]);
  assert.equal(harness.render().saveCompleteAction, "updated");

  // 삭제.
  for (const [response, expected] of [[jsonResponse(200, month), "deleted"], [htmlResponse(200), "deleted"], [jsonResponse(404, { error: "기록을 찾을 수 없습니다." }), "기록을 찾을 수 없습니다."], [NETWORK_FAILURE, "삭제에 실패했습니다."]]) {
    harness = createElectricMutationsHarness({ fetchResponse: reply(response) });
    await harness.render().deleteReading(reading);
    state = harness.render();
    assert.equal(harness.requests[0].method, "DELETE");
    assert.equal(expected === "deleted" ? state.saveCompleteAction : state.saveState.message, expected);
  }

  // 단가 저장.
  harness = createElectricMutationsHarness({ fetchResponse: reply(jsonResponse(200, {})) });
  await harness.render().saveRate("4400", "VND");
  assert.deepEqual(harness.requests[0], { url: "/api/settings", method: "PATCH", body: { electricityRateAmount: "4400", electricityRateCurrency: "VND" } });
  assert.deepEqual(harness.events, [["rateSaved"], ["reload"]]);
  assert.deepEqual({ ...harness.render().saveState }, { type: "success", message: "전기 단가를 저장했습니다." });
  for (const [response, message] of [[jsonResponse(400, { error: "단가 형식이 올바르지 않습니다." }), "단가 형식이 올바르지 않습니다."], [NETWORK_FAILURE, "전기 단가를 저장하지 못했습니다."], [htmlResponse(503), "전기 단가를 저장하지 못했습니다."]]) {
    harness = createElectricMutationsHarness({ fetchResponse: reply(response) });
    await harness.render().saveRate("4400", "VND");
    assert.deepEqual({ ...harness.render().saveState }, { type: "error", message });
    assert.deepEqual(harness.events, []);
    assert.equal(harness.render().rateSaving, false);
  }

  // 화면에는 서버 쓰기·응답 해석 복사본이 없다.
  const view = fs.readFileSync(path.join(rootDir, "components/electric/electric-view.tsx"), "utf8");
  assert.doesNotMatch(view, /\bfetch\(|response\.json|ELECTRIC_READING_EXISTS|ELECTRIC_READING_DATE_EXISTS/);
});

function createDatabaseHookHarness(file, exportName, { fetchResponse, options }) {
  const hooks = [];
  let index = 0;
  const requests = [];
  const cache = { applied: [], invalidated: 0 };
  const dom = { clicked: [], events: [], revoked: 0 };
  const gateway = loadClientWriteModule("lib/client/db-excel-gateway.ts", {
    cache,
    fetch: async (url, init = {}) => {
      const body = init.body instanceof FormData ? Object.fromEntries([...init.body.entries()].map(([key, value]) => [key, typeof value === "string" ? value : `file:${value.name}`])) : undefined;
      requests.push({ url, method: init.method ?? "GET", body });
      return fetchResponse(requests.length, requests.at(-1));
    },
  });
  const react = {
    useState: (initial) => {
      const slot = index++;
      if (!(slot in hooks)) hooks[slot] = typeof initial === "function" ? initial() : initial;
      return [hooks[slot], (value) => { hooks[slot] = typeof value === "function" ? value(hooks[slot]) : value; }];
    },
    useRef: (initial) => { const slot = index++; if (!(slot in hooks)) hooks[slot] = { current: initial }; return hooks[slot]; },
    useMemo: (callback) => { index++; return callback(); },
  };
  const context = vm.createContext({
    exports: {},
    URLSearchParams,
    FormData,
    URL: { createObjectURL: (blob) => `blob:${blob.size}`, revokeObjectURL: () => { dom.revoked += 1; } },
    CustomEvent: class { constructor(type) { this.type = type; } },
    window: { dispatchEvent: (event) => dom.events.push(event.type) },
    document: {
      createElement: () => ({ click() { dom.clicked.push({ href: this.href, download: this.download }); }, remove() {} }),
      body: { appendChild: () => {} },
    },
    require: (request) => {
      if (request === "react") return react;
      if (request.includes("db-excel-gateway")) return gateway;
      if (request.includes("transaction-cache")) return { invalidateMonthlyTransactionsCache: () => { cache.invalidated += 1; } };
      if (request.includes("pwa-provider")) return { TRANSACTIONS_SYNCED_EVENT: "transactions-synced" };
      return requireProject(request.slice(2));
    },
  });
  vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(rootDir, file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }, fileName: path.basename(file),
  }).outputText, context);
  const render = (overrides = {}) => { index = 0; Object.assign(options, overrides); return context.exports[exportName](options); };
  return { cache, dom, render, requests };
}

test("Task 93: the settings tab Excel and memo search controllers follow one response rule", async () => {
  const xlsx = new File(["x".repeat(1024)], "tx.xlsx");
  const preview = {
    supabaseConfigured: true, currency: "VND", scope: "all", from: null, to: null, totalRows: 2, validRows: 2, errorRows: 0,
    existingRowsToReplace: 5, commitAuthorizationConfigured: true, previewToken: "token-1", canCommit: true, errors: [],
  };
  const reply = (response) => () => (response === NETWORK_FAILURE ? (() => { throw new TypeError("Load failed"); })() : response);
  const blobResponse = (size) => ({ ok: true, status: 200, json: async () => { throw new SyntaxError("binary"); }, blob: async () => new Blob(["x".repeat(size)]) });
  const excelHarness = (fetchResponse) => {
    const committed = [];
    const harness = createDatabaseHookHarness("components/database/use-transactions-excel.ts", "useTransactionsExcel", {
      fetchResponse, options: { selectedCurrency: "VND", onCommitted: () => { committed.push("committed"); } },
    });
    return { ...harness, committed };
  };
  // 미리보기를 받은 상태까지 만든다(1번째 요청 = 미리보기).
  const previewed = async (commitResponse) => {
    const harness = excelHarness((count) => (count === 1 ? jsonResponse(200, preview) : (typeof commitResponse === "function" ? commitResponse() : reply(commitResponse)())));
    harness.render().handleFileChange(xlsx);
    await harness.render().handlePreview();
    harness.render().setConfirmed(true);
    return harness;
  };

  // 미리보기: 파일·기간·통화를 보내고 결과를 보여준다.
  let harness = await previewed(jsonResponse(200, { deletedRows: 5, insertedRows: 2 }));
  let state = harness.render();
  assert.deepEqual(harness.requests[0], { url: "/api/transactions/import/preview", method: "POST", body: { scope: "all", currency: "VND", file: "file:tx.xlsx" } });
  assert.equal(state.preview.previewToken, "token-1");
  assert.deepEqual({ ...state.status }, { type: "success", message: "미리보기가 준비되었습니다." });
  assert.equal(state.canCommit, true);

  // 반영 성공: 서명 토큰을 보내고, 캐시를 비우고, 달력에 알리고, 검색을 갱신한다.
  await state.handleCommit();
  state = harness.render();
  assert.equal(harness.requests[1].url, "/api/transactions/import/commit");
  assert.equal(harness.requests[1].body.preview_token, "token-1");
  assert.deepEqual({ ...state.status }, { type: "success", message: "반영 완료: 기존 5건 삭제, 신규 2건 삽입" });
  assert.deepEqual([harness.cache.invalidated, harness.dom.events, harness.committed], [1, ["transactions-synced"], ["committed"]]);
  assert.equal(state.preview, null);
  assert.equal(state.committing, false);

  // 반영 2xx인데 본문을 못 읽음 → 반영 완료(사용자 결정 1).
  harness = await previewed(htmlResponse(200));
  await harness.render().handleCommit();
  state = harness.render();
  assert.deepEqual({ ...state.status }, { type: "success", message: "반영했습니다." });
  assert.deepEqual([harness.cache.invalidated, harness.dom.events.length, harness.committed.length], [1, 1, 1]);

  // 반영 요청 뒤 응답 없음 → 캐시 비우고 안내, 미리보기는 남겨 다시 누를 수 있다(사용자 결정 2).
  harness = await previewed(NETWORK_FAILURE);
  await harness.render().handleCommit();
  state = harness.render();
  assert.deepEqual({ ...state.status }, { type: "error", message: "Excel 반영 결과를 확인하지 못했습니다. 달력에서 반영 여부를 확인해 주세요." });
  assert.deepEqual([harness.cache.invalidated, harness.dom.events.length, harness.committed.length], [1, 1, 0]);
  assert.equal(state.preview.previewToken, "token-1");
  assert.equal(state.canCommit, true, "the user can press commit again");

  // 반영 거절: 서버 문구 또는 기본 문구, 캐시는 그대로.
  for (const [response, message] of [
    [jsonResponse(400, { error: "미리보기 이후 대상 데이터가 변경되었습니다. 미리보기를 다시 생성해 주세요." }), "미리보기 이후 대상 데이터가 변경되었습니다. 미리보기를 다시 생성해 주세요."],
    [htmlResponse(502), "Excel 업로드 반영에 실패했습니다."],
  ]) {
    harness = await previewed(response);
    await harness.render().handleCommit();
    state = harness.render();
    assert.deepEqual({ ...state.status }, { type: "error", message });
    assert.deepEqual([harness.cache.invalidated, harness.committed.length], [0, 0]);
    assert.ok(state.preview);
  }

  // 미리보기 실패: 서버 문구, 읽을 수 없는 응답(2xx 포함)·연결 실패는 기본 문구. 미리보기는 비운다.
  for (const [response, message] of [
    [jsonResponse(400, { error: "Excel 파일 형식이 올바르지 않습니다." }), "Excel 파일 형식이 올바르지 않습니다."],
    [htmlResponse(200), "업로드 미리보기에 실패했습니다."],
    [NETWORK_FAILURE, "업로드 미리보기에 실패했습니다."],
  ]) {
    harness = excelHarness(reply(response));
    harness.render().handleFileChange(xlsx);
    await harness.render().handlePreview();
    state = harness.render();
    assert.deepEqual({ ...state.status }, { type: "error", message });
    assert.equal(state.preview, null);
  }

  // 파일 없음·2MB 초과는 요청하지 않는다.
  harness = excelHarness(reply(jsonResponse(200, preview)));
  await harness.render().handlePreview();
  assert.equal(harness.render().status.message, "업로드할 Excel 파일을 선택해 주세요.");
  harness.render().handleFileChange({ name: "big.xlsx", size: 3 * 1024 * 1024 });
  state = harness.render();
  assert.equal(state.file, null);
  assert.equal(state.visibleFileInputError, true);
  assert.equal(harness.requests.length, 0);

  // 통화가 바뀌면 이전 통화 기준의 미리보기를 비운다.
  harness = await previewed(jsonResponse(200, {}));
  harness.render({ selectedCurrency: "USD" });
  state = harness.render();
  assert.equal(state.preview, null);
  assert.equal(state.confirmed, false);

  // 다운로드: 성공은 파일 저장, 실패는 서버 문구 또는 기본 문구. 기간 오류는 요청하지 않는다.
  harness = excelHarness(reply(blobResponse(3)));
  await harness.render().handleDownload();
  assert.deepEqual(harness.requests[0], { url: "/api/transactions/export?scope=all&currency=VND", method: "GET", body: undefined });
  assert.deepEqual(harness.dom.clicked, [{ href: "blob:3", download: "transactions-VND-all.xlsx" }]);
  assert.equal(harness.dom.revoked, 1);
  assert.deepEqual({ ...harness.render().status }, { type: "success", message: "Excel 다운로드를 시작했습니다." });
  for (const [response, message] of [[jsonResponse(400, { error: "기간을 확인해 주세요." }), "기간을 확인해 주세요."], [htmlResponse(500), "Excel 다운로드에 실패했습니다."], [NETWORK_FAILURE, "Excel 다운로드에 실패했습니다."]]) {
    harness = excelHarness(reply(response));
    await harness.render().handleDownload();
    assert.deepEqual({ ...harness.render().status }, { type: "error", message });
    assert.equal(harness.dom.clicked.length, 0);
  }
  harness = excelHarness(reply(blobResponse(3)));
  harness.render().handleScopeChange("range");
  harness.render().setFrom("2026-11-10");
  harness.render().setTo("2026-11-01");
  await harness.render().handleDownload();
  assert.equal(harness.requests.length, 0);
  assert.equal(harness.render().status.message, "시작일은 종료일보다 늦을 수 없습니다.");

  // 메모 검색.
  const searchHarness = (fetchResponse) => createDatabaseHookHarness("components/database/use-transaction-search.ts", "useTransactionSearch", { fetchResponse, options: { selectedCurrency: "VND" } });
  const found = { transactions: [{ id: "t1", memo: "Grab Food" }], supabaseConfigured: true };
  const submit = async (harness, query) => {
    harness.render().setSearchQuery(query);
    await harness.render().handleSearch({ preventDefault() {} });
    return harness.render();
  };
  let finder = searchHarness(reply(jsonResponse(200, found)));
  state = await submit(finder, " Grab Food ");
  assert.equal(finder.requests[0].url, "/api/transactions/search?memo=Grab+Food");
  assert.deepEqual([...state.searchResults.map((item) => item.id)], ["t1"]);
  assert.equal(state.searchSubmitted, true);
  assert.equal(state.searching, false);

  finder = searchHarness(reply(jsonResponse(200, found)));
  state = await submit(finder, "   ");
  assert.equal(finder.requests.length, 0);
  assert.equal(state.searchInputError, true);
  assert.equal(state.searchStatus.message, "검색어를 입력해 주세요.");

  for (const [response, message] of [[jsonResponse(500, { error: "검색 중 오류가 발생했습니다." }), "검색 중 오류가 발생했습니다."], [htmlResponse(200), "검색에 실패했습니다."], [NETWORK_FAILURE, "검색에 실패했습니다."]]) {
    finder = searchHarness(reply(response));
    state = await submit(finder, "grab");
    assert.deepEqual({ ...state.searchStatus }, { type: "error", message });
    assert.equal(state.searchResults.length, 0);
    assert.equal(state.searching, false);
  }

  finder = searchHarness(reply(jsonResponse(200, { transactions: [], supabaseConfigured: false })));
  state = await submit(finder, "grab");
  assert.equal(state.searchStatus.message, "Supabase 환경변수가 없어 검색할 수 없습니다.");

  // 검색창을 비운 뒤 늦게 도착한 응답은 결과를 다시 채우지 않는다.
  let releaseSearch;
  finder = searchHarness(() => new Promise((resolve) => { releaseSearch = () => resolve(jsonResponse(200, found)); }));
  finder.render().setSearchQuery("grab");
  const pending = finder.render().handleSearch({ preventDefault() {} });
  await new Promise((resolve) => setImmediate(resolve));
  finder.render().clearSearch();
  releaseSearch();
  await pending;
  state = finder.render();
  assert.equal(state.searchResults.length, 0);
  assert.equal(state.searchSubmitted, false);

  // Excel 반영 뒤 검색 갱신: 검색한 결과가 있을 때만 다시 읽고, 실패하면 비우고 안내한다.
  finder = searchHarness((count) => { if (count === 1) return jsonResponse(200, found); throw new TypeError("Load failed"); });
  await submit(finder, "grab");
  await finder.render().refreshAfterImport();
  state = finder.render();
  assert.equal(finder.requests.length, 2);
  assert.equal(state.searchResults.length, 0);
  assert.deepEqual({ ...state.searchStatus }, { type: "info", message: "Excel 반영은 완료되었지만 기존 검색 결과는 초기화했습니다. 다시 검색해 주세요." });
  finder = searchHarness(reply(jsonResponse(200, found)));
  await finder.render().refreshAfterImport();
  assert.equal(finder.requests.length, 0, "nothing searched yet → no request");

  // 통화가 바뀌면 검색 결과를 비운다.
  finder = searchHarness(reply(jsonResponse(200, found)));
  await submit(finder, "grab");
  finder.render({ selectedCurrency: "USD" });
  assert.equal(finder.render().searchResults.length, 0);

  // 화면에는 서버 요청·응답 해석 복사본이 없다.
  const view = fs.readFileSync(path.join(rootDir, "components/database/database-view.tsx"), "utf8");
  assert.doesNotMatch(view, /\bfetch\(|response\.json|invalidateMonthlyTransactionsCache|TRANSACTIONS_SYNCED_EVENT/);
});

function createElectricStoreClient({ rows = [], rowsError = null, settingsRow = null, settingsError = null, currentRow = null } = {}) {
  const calls = [];
  const client = {
    from(table) {
      if (table === "app_settings") {
        const query = {
          select(columns) { calls.push(["settings", columns]); return query; },
          eq() { return query; },
          async maybeSingle() { return { data: settingsRow, error: settingsError }; },
        };
        return query;
      }
      assert.equal(table, "electric_meter_readings");
      let deleting = false;
      const query = {
        select(columns) { calls.push(["readings", columns]); return query; },
        delete() { deleting = true; calls.push(["delete"]); return query; },
        is() { return query; },
        eq() { return query; },
        gte() { return query; },
        lt() { return query; },
        async maybeSingle() { return { data: currentRow, error: null }; },
        async order() { calls.push(["month"]); return { data: rows, error: rowsError }; },
        then(resolve, reject) { return deleting ? Promise.resolve({ error: null }).then(resolve, reject) : undefined; },
      };
      return query;
    },
  };
  return { client, calls };
}

test("Task 88: electric routes read month rows and rate settings through one electric record store", async () => {
  const store = requireProject("lib/electric/electric-record-store.ts");
  const { buildElectricReadingsResponse } = requireProject("lib/electric/calculations.ts");
  const { DEFAULT_ELECTRICITY_RATE_SETTINGS } = requireProject("lib/electric/constants.ts");
  const rows = [
    { id: "r1", reading_date: "2026-11-01", meter_value: "100", rate_vnd_per_unit: "4400", vnd_to_krw: "0.055", rate_currency: "VND", rate_amount_per_unit: "4400", rate_to_krw: "0.055" },
    { id: "r2", reading_date: "2026-11-05", meter_value: 112.5, rate_vnd_per_unit: 4400, vnd_to_krw: 0.055, rate_currency: "VND", rate_amount_per_unit: 4400, rate_to_krw: 0.055 },
  ];
  const settingsRow = { electricity_rate_amount: 3, electricity_rate_currency: "USD", electricity_rate_to_krw: 1400 };

  // 단가 설정 행 → 문자열 설정. 행이 없으면 기본 단가.
  assert.deepEqual({ ...store.toElectricityRateSettings(settingsRow) }, { electricityRateAmount: "3", electricityRateCurrency: "USD", electricityRateToKrw: "1400" });
  assert.deepEqual({ ...store.toElectricityRateSettings(null) }, { ...DEFAULT_ELECTRICITY_RATE_SETTINGS });
  assert.equal(DEFAULT_ELECTRICITY_RATE_SETTINGS.electricityRateAmount, "4400");

  // 월 응답: 기록 → 설정 순서로 읽고, 응답은 기존 buildElectricReadingsResponse 그대로.
  let fake = createElectricStoreClient({ rows, settingsRow });
  let response = await store.respondWithElectricMonth(fake.client, "2026-11");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), JSON.parse(JSON.stringify(buildElectricReadingsResponse(rows, "2026-11", true, store.toElectricityRateSettings(settingsRow)))));
  assert.deepEqual(fake.calls, [["readings", store.ELECTRIC_READING_SELECT], ["month"], ["settings", store.ELECTRICITY_RATE_SETTINGS_SELECT]]);

  const originalConsoleError = console.error;
  console.error = () => {};
  try {
    fake = createElectricStoreClient({ rows, rowsError: { message: "down" }, settingsRow });
    response = await store.respondWithElectricMonth(fake.client, "2026-11");
    assert.equal(response.status, 500);
    assert.equal((await response.json()).error, "전기 데이터를 불러오지 못했습니다.");
    assert.ok(!fake.calls.some(([kind]) => kind === "settings"), "settings are not read after a rows error");

    fake = createElectricStoreClient({ rows, settingsError: { message: "down" } });
    response = await store.respondWithElectricMonth(fake.client, "2026-11");
    assert.equal(response.status, 500);
    assert.equal((await response.json()).error, "전기 단가 설정을 불러오지 못했습니다.");
  } finally {
    console.error = originalConsoleError;
  }

  // 삭제 API도 같은 저장소로 응답한다. 설정 행이 없으면 기본 단가가 응답에 들어간다.
  const supabaseModule = requireProject("lib/supabase/server.ts");
  const originalGetClient = supabaseModule.getSupabaseAdminClient;
  fake = createElectricStoreClient({ rows, currentRow: rows[1] });
  try {
    supabaseModule.getSupabaseAdminClient = () => fake.client;
    const { DELETE } = requireProject("app/api/electric-readings/[id]/route.ts");
    response = await DELETE(new Request(`http://localhost/api/electric-readings/${CLIENT_TX_ID}`, { method: "DELETE" }), { params: Promise.resolve({ id: CLIENT_TX_ID }) });
  } finally {
    supabaseModule.getSupabaseAdminClient = originalGetClient;
  }
  assert.equal(response.status, 200);
  const deleted = await response.json();
  assert.equal(deleted.summary.electricityRateAmount, "4400");
  assert.equal(deleted.summary.electricityRateCurrency, "VND");
  assert.deepEqual(fake.calls.map(([kind]) => kind), ["readings", "delete", "readings", "month", "settings"]);

  // 복사본이 남지 않았다: 조회 열·월 조회·설정 조회는 저장소에만, 기본 단가 "4400"은 constants에만.
  for (const file of ["app/api/electric-readings/route.ts", "app/api/electric-readings/[id]/route.ts"]) {
    const source = fs.readFileSync(path.join(rootDir, file), "utf8");
    assert.doesNotMatch(source, /ELECTRIC_SELECT =|function fetchMonthRows|function fetchRateSettings|function fetchElectricityRateSettings|from\("app_settings"\)/, file);
    assert.match(source, /respondWithElectricMonth\(supabase, month\)/, file);
  }
  const settingsRoute = fs.readFileSync(path.join(rootDir, "app/api/settings/route.ts"), "utf8");
  assert.match(settingsRoute, /\.\.\.toElectricityRateSettings\(settings\)/);
  const offenders = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(path.join(rootDir, dir), { withFileTypes: true })) {
      const relative = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(relative);
      else if (/\.(ts|tsx)$/.test(entry.name) && relative !== path.join("lib", "electric", "constants.ts")
        && fs.readFileSync(path.join(rootDir, relative), "utf8").includes('"4400"')) offenders.push(relative);
    }
  };
  for (const dir of ["app", "lib", "components"]) walk(dir);
  assert.deepEqual(offenders, [], "the default electricity rate lives only in lib/electric/constants.ts");
});

test("Task 89: an electric record converts its tariff to VND with its own vnd_to_krw only", async () => {
  const { electricRateVndPerUnit } = requireProject("lib/electric/calculations.ts");
  const { convertCurrencyToKrw, convertKrwToCurrency } = requireProject("lib/fx/money.ts");

  // VND 단가는 환율과 상관없이 그대로. 다른 통화는 단가 환율 → KRW → 그 기록의 vnd_to_krw.
  assert.equal(electricRateVndPerUnit({ rateAmount: "4400", rateCurrency: "VND", rateToKrw: "0.0056", vndToKrw: "0.0055" }), "4400");
  const usdKrw = convertCurrencyToKrw("0.17", "USD", "1400");
  assert.equal(
    electricRateVndPerUnit({ rateAmount: "0.17", rateCurrency: "USD", rateToKrw: "1400", vndToKrw: "0.0055" }),
    convertKrwToCurrency(usdKrw, "VND", "0.0055"),
  );
  assert.equal(electricRateVndPerUnit({ rateAmount: "abc", rateCurrency: "USD", rateToKrw: "1400", vndToKrw: "0.0055" }), "");

  // 저장 API: 앱이 보낸 환율(0.0055)과 서버가 새로 받은 환율(0.005)이 달라도 rate_vnd_per_unit은 기록의 환율로만 구한다.
  const body = { readingDate: "2026-11-06", meterValue: "130", vndToKrw: "0.0055" };
  const vnd = await invokeElectricSave(body, {
    rateSettings: { electricity_rate_amount: "4400", electricity_rate_currency: "VND", electricity_rate_to_krw: "0.0056" },
  });
  assert.equal(vnd.status, 200);
  assert.equal(vnd.rpcCalls[0].params.p_rate_vnd_per_unit, "4400", "a VND tariff is stored as typed");
  assert.equal(vnd.rpcCalls[0].params.p_vnd_to_krw, "0.0055");
  assert.equal(vnd.rpcCalls[0].params.p_rate_to_krw, "0.0056", "the tariff's own rate is unchanged");

  const usd = await invokeElectricSave(body, {
    rateSettings: { electricity_rate_amount: "0.17", electricity_rate_currency: "USD", electricity_rate_to_krw: null },
    serverRatesToKrw: { VND: "0.005", KRW: "1", USD: "1400" },
  });
  assert.equal(usd.status, 200);
  assert.equal(usd.rpcCalls[0].params.p_rate_to_krw, "1400", "a missing tariff rate still comes from the server");
  assert.equal(usd.rpcCalls[0].params.p_rate_vnd_per_unit, convertKrwToCurrency(usdKrw, "VND", "0.0055"));
  assert.notEqual(usd.rpcCalls[0].params.p_rate_vnd_per_unit, convertKrwToCurrency(usdKrw, "VND", "0.005"), "not the server's VND rate");
});

test("dismissing a bank notification only changes a pending one and reports a processed one as 409", async () => {
  const { PATCH } = requireProject("app/api/bank-notifications/[id]/route.ts");
  const patch = (id, body) => PATCH(new Request(`http://localhost/api/bank-notifications/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }), { params: Promise.resolve({ id }) });

  const dismissed = await invokeWithSupabase([{ data: [{ id: BANK_ID }], error: null }], () => patch(BANK_ID, { status: "dismissed" }));
  assert.equal(dismissed.status, 200);
  const ops = dismissed.calls[0].ops;
  assert.equal(dismissed.calls[0].table, "bank_notifications");
  assert.deepEqual(ops.find(([op]) => op === "update"), ["update", { status: "dismissed" }]);
  assert.ok(ops.some(([op, column, value]) => op === "eq" && column === "status" && value === "pending"), "only pending rows may be dismissed");
  assert.ok(ops.some(([op, column, value]) => op === "eq" && column === "id" && value === BANK_ID));
  assert.ok(ops.some(([op, column, value]) => op === "is" && column === "user_id" && value === null));

  const processed = await invokeWithSupabase([{ data: [], error: null }], () => patch(BANK_ID, { status: "dismissed" }));
  assert.equal(processed.status, 409);
  assert.equal(processed.payload.code, "BANK_NOTIFICATION_NOT_PENDING");

  for (const [id, body, error] of [
    ["bad-id", { status: "dismissed" }, "알림 식별자를 확인해 주세요."],
    [BANK_ID, { status: "registered" }, "알림 상태를 확인해 주세요."],
    [BANK_ID, { status: "pending" }, "알림 상태를 확인해 주세요."],
    [BANK_ID, "{broken", "요청 형식을 확인해 주세요."],
  ]) {
    const rejected = await invokeWithSupabase([], () => patch(id, body));
    assert.equal(rejected.status, 400, `${id} ${JSON.stringify(body)}`);
    assert.equal(rejected.payload.error, error);
    assert.equal(rejected.calls.length, 0);
  }
});

test("pending bank notification list reads only pending rows and keeps amounts as exact strings", async () => {
  const { GET } = requireProject("app/api/bank-notifications/route.ts");
  const listed = await invokeWithSupabase([{
    data: [
      { id: BANK_ID, kind: "card_approval", amount_vnd: 22000, spent_date: "2026-11-03", memo: "Shopee", received_at: "2026-11-03T08:55:27+00:00", raw_text: "Debit정상승인 …" },
      { id: CLIENT_TX_ID, kind: "unparsed", amount_vnd: null, spent_date: "2026-11-03", memo: null, received_at: "2026-11-03T09:00:00+00:00", raw_text: "알 수 없는 알림" },
    ],
    error: null,
  }], () => GET());
  assert.equal(listed.status, 200);
  assert.equal(listed.payload.supabaseConfigured, true);
  assert.deepEqual(listed.payload.notifications.map((item) => [item.kind, item.amountVnd, item.memo]), [
    ["card_approval", "22000", "Shopee"],
    ["unparsed", null, ""],
  ]);
  const ops = listed.calls[0].ops;
  assert.ok(ops.some(([op, columns]) => op === "select" && /\bcategory\b/.test(columns)));
  assert.ok(ops.some(([op, column, value]) => op === "eq" && column === "status" && value === "pending"));
  assert.ok(ops.some(([op, column, value]) => op === "is" && column === "user_id" && value === null));
  assert.ok(ops.some(([op, column, options]) => op === "order" && column === "received_at" && options.ascending === true));
});

test("calendar opens bank notifications in the shared quick-add sheet as an online-only VND draft", () => {
  const view = fs.readFileSync(path.join(rootDir, "components/calendar/calendar-view.tsx"), "utf8");
  const sheet = fs.readFileSync(path.join(rootDir, "components/calendar/calendar-quick-add-sheet.tsx"), "utf8");
  const form = fs.readFileSync(path.join(rootDir, "components/forms/use-spending-form.ts"), "utf8");
  const hook = fs.readFileSync(path.join(rootDir, "components/calendar/use-bank-notifications.ts"), "utf8");

  // 같은 입력 시트를 쓰고, 금액이 채워져 있으니 키보드를 자동으로 띄우지 않는다.
  assert.match(view, /<CalendarQuickAddSheet[\s\S]*?bankNotification=\{bankNotificationDraft\}[\s\S]*?autoFocus=\{false\}/);
  assert.match(view, /data-pull-refresh-draft=\{Boolean\(quickAddDate \|\| bankNotificationDraft/);
  assert.match(sheet, /bankNotificationId: bankNotification\.id,\s*fixedInputCurrency: "VND"/);
  assert.match(sheet, /<ConfirmDialog[\s\S]*?title="이 알림을 무시할까요\?"/);
  assert.match(sheet, /<CategoryChips\b/);
  // 오프라인 보관함 경로는 알림 연결을 모르므로 알림 등록을 넣지 않는다.
  assert.match(form, /const offlineDraft = clientTransactionId && !bankNotificationMode \?/);
  assert.match(form, /outboxSupported && !bankNotificationMode/);
  assert.match(form, /\.\.\.\(bankNotificationId \? \{ bankNotificationId \} : \{\}\)/);
  // 단축어로 들어오는 목록은 캐시하지 않는다(로그아웃 캐시 삭제 경로를 늘리지 않음).
  assert.match(hook, /requestApi\("\/api\/bank-notifications", \{ cache: "no-store" \}\)/);
  assert.doesNotMatch(hook, /localStorage|persistent-cache|response-cache/);
  assert.match(hook, /visibilitychange/);
});

test("memo rules replace a card merchant by the first matching keyword, ignoring case and spacing", () => {
  const { applyMemoRules, validateMemoRuleInput } = requireProject("lib/bank-notification/memo-rules.ts");
  const rules = [
    { keyword: "shopee", memo: "쇼피", category: "생활" },
    { keyword: "Shopee  Food", memo: "쇼피 음식", category: "식비" },
    { keyword: "GRAB", memo: "그랩", category: null },
    { keyword: "metro", memo: "메트로", category: "없는분류" },
  ];
  assert.deepEqual(applyMemoRules("Shopee", rules), { memo: "쇼피", category: "생활" });
  assert.deepEqual(applyMemoRules("SHOPEEPAY*HCM", rules), { memo: "쇼피", category: "생활" });
  assert.deepEqual(applyMemoRules("Shopee Food", rules), { memo: "쇼피", category: "생활" }, "the first created rule wins");
  assert.deepEqual(applyMemoRules("grab*ride", rules), { memo: "그랩", category: null }, "a rule without a category keeps the sheet default");
  assert.deepEqual(applyMemoRules("METRO LINE", rules), { memo: "메트로", category: null }, "an unknown stored category is ignored");
  assert.deepEqual(applyMemoRules("LOTTE MART", rules), { memo: "LOTTE MART", category: null }, "no match keeps the merchant text");
  assert.deepEqual(applyMemoRules("Shopee", []), { memo: "Shopee", category: null });
  // 계좌 출금용: 걸리는 규칙이 없으면 null (Task 77)
  const { findMemoRule } = requireProject("lib/bank-notification/memo-rules.ts");
  assert.deepEqual(findMemoRule("SAMPLE USER  shopee TRANSFER", rules), { memo: "쇼피", category: "생활" });
  assert.equal(findMemoRule("LOTTE MART", rules), null);
  assert.equal(findMemoRule("", rules), null);
  assert.equal(findMemoRule("   ", [{ keyword: " ", memo: "빈칸" }]), null);
  // Task 81: 띄어쓰기 무시 — "King Food" 규칙이 붙여 쓴 문구에 걸린다.
  const kingRules = [{ keyword: "King Food", memo: "킹푸드", category: "식비" }];
  assert.deepEqual(findMemoRule("KINGFOODMA", kingRules), { memo: "킹푸드", category: "식비" });
  assert.deepEqual(findMemoRule("king food ho chi minh", kingRules), { memo: "킹푸드", category: "식비" });
  assert.equal(findMemoRule("KING FDOOD", kingRules), null);

  assert.deepEqual(validateMemoRuleInput("  shopee   pay ", " 쇼피 "), { ok: true, keyword: "shopee pay", memo: "쇼피", category: null });
  assert.deepEqual(validateMemoRuleInput("shopee", "쇼피", "생활"), { ok: true, keyword: "shopee", memo: "쇼피", category: "생활" });
  assert.deepEqual(validateMemoRuleInput("shopee", "쇼피", null), { ok: true, keyword: "shopee", memo: "쇼피", category: null });
  for (const category of ["", "교통", 1, ["생활"]]) {
    assert.equal(validateMemoRuleInput("shopee", "쇼피", category).ok, false, JSON.stringify(category));
  }
  for (const [keyword, memo] of [["", "쇼피"], ["   ", "쇼피"], ["shopee", ""], ["shopee", "  "], [1, "쇼피"], ["shopee", null], ["a".repeat(101), "쇼피"], ["shopee", "가".repeat(201)]]) {
    assert.equal(validateMemoRuleInput(keyword, memo).ok, false, JSON.stringify([keyword, memo]));
  }
});

async function postIntake(body) {
  const { POST } = requireProject("app/api/bank-notifications/intake/route.ts");
  const token = "t".repeat(40);
  const previous = process.env.BANK_NOTIFICATION_TOKEN;
  process.env.BANK_NOTIFICATION_TOKEN = token;
  try {
    return await POST(new Request("http://localhost/api/bank-notifications/intake", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }));
  } finally {
    if (previous === undefined) delete process.env.BANK_NOTIFICATION_TOKEN;
    else process.env.BANK_NOTIFICATION_TOKEN = previous;
  }
}

test("intake stores the rule memo for a matching card approval and keeps the raw notification text", async () => {
  const card = "Debit정상승인 SAMPLE USER님(**02) 03-11-2026/15:55/22,000/Shopee,출금가능금액 1,000(VND)";
  const receivedAt = "2026-11-03T15:55:27+07:00";

  const replaced = await invokeWithSupabase([
    { data: [{ keyword: "shopee", memo: "쇼피", category: "생활" }], error: null },
    { data: null, error: null },
  ], () => postIntake({ text: card, receivedAt }));
  assert.equal(replaced.status, 201);
  assert.equal(replaced.calls[0].table, "bank_memo_rules");
  assert.ok(replaced.calls[0].ops.some(([op, column, options]) => op === "order" && column === "created_at" && options.ascending === true));
  const insert = replaced.calls[1].ops.find(([op]) => op === "insert")[1];
  assert.equal(replaced.calls[1].table, "bank_notifications");
  assert.equal(insert.memo, "쇼피");
  assert.equal(insert.category, "생활", "the rule category is stored with the notification");
  assert.ok(replaced.calls[0].ops.some(([op, columns]) => op === "select" && /category/.test(columns)));
  assert.equal(insert.raw_text, card);
  assert.equal(insert.amount_vnd, "22000");

  const unmatched = await invokeWithSupabase([
    { data: [{ keyword: "grab", memo: "그랩" }], error: null },
    { data: null, error: null },
  ], () => postIntake({ text: card, receivedAt }));
  assert.equal(unmatched.calls[1].ops.find(([op]) => op === "insert")[1].memo, "Shopee");
  assert.equal(unmatched.calls[1].ops.find(([op]) => op === "insert")[1].category, null, "no match leaves the category to the sheet default");

  const rulesFailed = await invokeWithSupabase([
    { data: null, error: { code: "42P01", message: "relation does not exist" } },
    { data: null, error: null },
  ], () => postIntake({ text: card, receivedAt }));
  assert.equal(rulesFailed.status, 201, "a rule lookup failure must not lose the notification");
  assert.equal(rulesFailed.calls[1].ops.find(([op]) => op === "insert")[1].memo, "Shopee");
  assert.equal(rulesFailed.calls[1].ops.find(([op]) => op === "insert")[1].category, null);

  // 계좌 출금 (Task 77): 금액 뒤 문구가 없으면 규칙을 읽지 않는다.
  const bareWithdrawal = await invokeWithSupabase([{ data: null, error: null }], () => postIntake({
    text: "계좌번호 **1234 출금- VND 100,000. 사용 가능한 잔액. VND 200,000.",
    receivedAt,
  }));
  assert.equal(bareWithdrawal.status, 201);
  assert.deepEqual(bareWithdrawal.calls.map((call) => call.table), ["bank_notifications"], "a withdrawal without trailing text has nothing to match");
  assert.equal(bareWithdrawal.calls[0].ops.find(([op]) => op === "insert")[1].memo, "");
  assert.equal(bareWithdrawal.calls[0].ops.find(([op]) => op === "insert")[1].category, null);

  const transferText = "계좌번호 **1234 출금- VND 100,000. 사용 가능한 잔액. VND 1,500,000. SAMPLE USER TRANSFER";
  const transferRules = { data: [{ keyword: "grab", memo: "그랩", category: null }, { keyword: "user transfer", memo: "집세", category: "주거" }], error: null };
  const matchedWithdrawal = await invokeWithSupabase([transferRules, { data: null, error: null }], () => postIntake({ text: transferText, receivedAt }));
  assert.equal(matchedWithdrawal.status, 201);
  assert.deepEqual(matchedWithdrawal.calls.map((call) => call.table), ["bank_memo_rules", "bank_notifications"]);
  const matchedInsert = matchedWithdrawal.calls[1].ops.find(([op]) => op === "insert")[1];
  assert.equal(matchedInsert.kind, "account_withdrawal");
  assert.equal(matchedInsert.amount_vnd, "100000");
  assert.equal(matchedInsert.memo, "집세");
  assert.equal(matchedInsert.category, "주거");
  assert.equal(matchedInsert.raw_text, transferText);

  const unmatchedWithdrawal = await invokeWithSupabase([
    { data: [{ keyword: "shopee", memo: "쇼피", category: "생활" }], error: null },
    { data: null, error: null },
  ], () => postIntake({ text: transferText, receivedAt }));
  const unmatchedInsert = unmatchedWithdrawal.calls[1].ops.find(([op]) => op === "insert")[1];
  assert.equal(unmatchedInsert.memo, "", "an unmatched withdrawal keeps the memo empty (Task 76)");
  assert.equal(unmatchedInsert.category, null);

  // 잔액 숫자·안내 문구에는 규칙이 걸리지 않는다.
  const balanceOnly = await invokeWithSupabase([
    { data: [{ keyword: "1,875", memo: "잔액", category: "기타" }, { keyword: "사용 가능한 잔액", memo: "안내", category: "기타" }], error: null },
    { data: null, error: null },
  ], () => postIntake({ text: transferText, receivedAt }));
  assert.equal(balanceOnly.calls[1].ops.find(([op]) => op === "insert")[1].memo, "");

  const withdrawalRulesFailed = await invokeWithSupabase([
    { data: null, error: { code: "42P01", message: "relation does not exist" } },
    { data: null, error: null },
  ], () => postIntake({ text: transferText, receivedAt }));
  assert.equal(withdrawalRulesFailed.status, 201, "a rule lookup failure must not lose the withdrawal");
  assert.equal(withdrawalRulesFailed.calls[1].ops.find(([op]) => op === "insert")[1].memo, "");
  assert.equal(withdrawalRulesFailed.calls[1].ops.find(([op]) => op === "insert")[1].category, null);
});

test("memo rule API validates input, maps duplicates to 409 and deletes by id", async () => {
  const { GET, POST } = requireProject("app/api/bank-memo-rules/route.ts");
  const { DELETE } = requireProject("app/api/bank-memo-rules/[id]/route.ts");
  const post = (body) => POST(new Request("http://localhost/api/bank-memo-rules", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
  const remove = (id) => DELETE(new Request(`http://localhost/api/bank-memo-rules/${id}`, { method: "DELETE" }), { params: Promise.resolve({ id }) });

  const listed = await invokeWithSupabase([{ data: [
    { id: BANK_ID, keyword: "shopee", memo: "쇼피", category: "생활" },
    { id: CLIENT_TX_ID, keyword: "grab", memo: "그랩", category: null },
  ], error: null }], () => GET());
  assert.equal(listed.status, 200);
  assert.deepEqual(listed.payload.rules, [
    { id: BANK_ID, keyword: "shopee", memo: "쇼피", category: "생활" },
    { id: CLIENT_TX_ID, keyword: "grab", memo: "그랩", category: null },
  ]);
  assert.ok(listed.calls[0].ops.some(([op, column]) => op === "order" && column === "created_at"));

  const created = await invokeWithSupabase([
    { count: 0, data: null, error: null },
    { data: { id: BANK_ID, keyword: "shopee pay", memo: "쇼피", category: "생활" }, error: null },
  ], () => post({ keyword: " shopee  pay ", memo: "쇼피 ", category: "생활" }));
  assert.equal(created.status, 201);
  assert.deepEqual(created.calls[1].ops.find(([op]) => op === "insert")[1], { user_id: null, keyword: "shopee pay", memo: "쇼피", category: "생활" });
  assert.deepEqual(created.payload.rule, { id: BANK_ID, keyword: "shopee pay", memo: "쇼피", category: "생활" });

  const withoutCategory = await invokeWithSupabase([
    { count: 0, data: null, error: null },
    { data: { id: BANK_ID, keyword: "grab", memo: "그랩", category: null }, error: null },
  ], () => post({ keyword: "grab", memo: "그랩" }));
  assert.equal(withoutCategory.status, 201);
  assert.equal(withoutCategory.calls[1].ops.find(([op]) => op === "insert")[1].category, null);

  const duplicate = await invokeWithSupabase([
    { count: 1, data: null, error: null },
    { data: null, error: { code: "23505", message: "duplicate key" } },
  ], () => post({ keyword: "SHOPEE", memo: "쇼피" }));
  assert.equal(duplicate.status, 409);

  const full = await invokeWithSupabase([{ count: 100, data: null, error: null }], () => post({ keyword: "grab", memo: "그랩" }));
  assert.equal(full.status, 400);
  assert.equal(full.calls.length, 1);

  for (const body of ["{broken", { keyword: "", memo: "쇼피" }, { keyword: "shopee", memo: "" }, { keyword: 1, memo: "쇼피" }, { keyword: "shopee", memo: "쇼피", category: "교통" }]) {
    const rejected = await invokeWithSupabase([], () => post(body));
    assert.equal(rejected.status, 400, JSON.stringify(body));
    assert.equal(rejected.calls.length, 0);
  }

  const deleted = await invokeWithSupabase([{ data: [{ id: BANK_ID }], error: null }], () => remove(BANK_ID));
  assert.equal(deleted.status, 200);
  assert.ok(deleted.calls[0].ops.some(([op]) => op === "delete"));
  assert.ok(deleted.calls[0].ops.some(([op, column, value]) => op === "eq" && column === "id" && value === BANK_ID));
  const missing = await invokeWithSupabase([{ data: [], error: null }], () => remove(BANK_ID));
  assert.equal(missing.status, 404);
  const badId = await invokeWithSupabase([], () => remove("bad-id"));
  assert.equal(badId.status, 400);
  assert.equal(badId.calls.length, 0);
});

test("settings tab shows memo rules from an uncached request without touching /api/settings", () => {
  const view = fs.readFileSync(path.join(rootDir, "components/database/database-view.tsx"), "utf8");
  const section = fs.readFileSync(path.join(rootDir, "components/database/bank-memo-rules-section.tsx"), "utf8");
  assert.match(view, /<BankMemoRulesSection \/>/);
  assert.match(section, /requestApi\("\/api\/bank-memo-rules", \{ cache: "no-store" \}\)/);
  assert.doesNotMatch(section, /localStorage|persistent-cache|response-cache|\/api\/settings/);
  assert.match(section, /data-pull-refresh-draft=\{Boolean\(addDirty \|\| editDirty \|\| confirmingDelete \|\| confirmingDiscard\)\}/);
  // 규칙마다 카테고리를 고른다. 기본 선택은 입력 시트 기본값과 같은 식비.
  assert.match(section, /useState<SpendingCategory>\("식비"\)/);
  assert.match(section, /<CategoryChips value=\{category\}/);
  assert.match(section, /JSON\.stringify\(\{ keyword, memo, category \}\)/);
});

test("currency selection lives at the bottom of the calculator tab, not in the settings tab", () => {
  const calculator = fs.readFileSync(path.join(rootDir, "components/forms/exchange-calculator.tsx"), "utf8");
  const view = fs.readFileSync(path.join(rootDir, "components/database/database-view.tsx"), "utf8");
  const section = fs.readFileSync(path.join(rootDir, "components/settings/currency-selection-section.tsx"), "utf8");
  // 계산 탭 루트의 마지막 요소가 통화 선택 칸이다.
  assert.match(calculator, /<CurrencySelectionSection \/>\s*<\/div>\s*\);\s*\}/);
  const exchangeComponent = calculator.slice(calculator.indexOf("export function ExchangeCalculator"), calculator.indexOf("\n}\n", calculator.indexOf("export function ExchangeCalculator")));
  assert.ok(exchangeComponent.lastIndexOf("</section>") < exchangeComponent.indexOf("<CurrencySelectionSection />"), "currency selection comes after the gain/loss section");
  assert.match(section, />통화 선택</);
  assert.match(section, /updateSelectedCurrency\(currencyDraft\)/);
  assert.match(section, /aria-label="통화 검색"/);
  assert.match(section, /data-pull-refresh-draft=\{Boolean\(editingCurrency \|\| currencyDraft !== selectedCurrency\)\}/);
  assert.match(section, /data-pull-refresh-busy=\{currencySaving\}/);
  // 설정 탭에는 통화 선택 칸이 없고, 통화가 바뀌면 이전 통화 기준의 미리보기·검색 결과를 비운다.
  assert.doesNotMatch(view, /통화 선택|CurrencySelectionSection|updateSelectedCurrency|통화 검색/);
  // 통화가 바뀌면 미리보기·검색 결과를 비우는 동작은 controller hook 동작 테스트(Task 93)가 확인한다.
});

test("memo rule PATCH validates input, keeps the rule order and maps duplicates and missing rules", async () => {
  const { PATCH } = requireProject("app/api/bank-memo-rules/[id]/route.ts");
  const patch = (id, body) => PATCH(new Request(`http://localhost/api/bank-memo-rules/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }), { params: Promise.resolve({ id }) });

  const updated = await invokeWithSupabase([
    { data: [{ id: BANK_ID, keyword: "shopee food", memo: "쇼피 음식", category: "식비" }], error: null },
  ], () => patch(BANK_ID, { keyword: " shopee  food ", memo: " 쇼피 음식", category: "식비" }));
  assert.equal(updated.status, 200);
  assert.deepEqual(updated.payload.rule, { id: BANK_ID, keyword: "shopee food", memo: "쇼피 음식", category: "식비" });
  const ops = updated.calls[0].ops;
  assert.equal(updated.calls[0].table, "bank_memo_rules");
  assert.deepEqual(ops.find(([op]) => op === "update")[1], { keyword: "shopee food", memo: "쇼피 음식", category: "식비" }, "created_at is not touched, so the rule order stays");
  assert.ok(ops.some(([op, column, value]) => op === "eq" && column === "id" && value === BANK_ID));
  assert.ok(ops.some(([op, column, value]) => op === "is" && column === "user_id" && value === null));

  const duplicate = await invokeWithSupabase([{ data: null, error: { code: "23505", message: "duplicate key" } }], () => patch(BANK_ID, { keyword: "GRAB", memo: "그랩", category: "생활" }));
  assert.equal(duplicate.status, 409);
  const missing = await invokeWithSupabase([{ data: [], error: null }], () => patch(BANK_ID, { keyword: "grab", memo: "그랩", category: "생활" }));
  assert.equal(missing.status, 404);

  for (const [id, body] of [
    ["bad-id", { keyword: "grab", memo: "그랩" }],
    [BANK_ID, "{broken"],
    [BANK_ID, { keyword: " ", memo: "그랩" }],
    [BANK_ID, { keyword: "grab", memo: "" }],
    [BANK_ID, { keyword: "grab", memo: "그랩", category: "교통" }],
  ]) {
    const rejected = await invokeWithSupabase([], () => patch(id, body));
    assert.equal(rejected.status, 400, JSON.stringify([id, body]));
    assert.equal(rejected.calls.length, 0);
  }
});

test("settings rule rows edit in place from a pencil button next to the trash button", () => {
  const section = fs.readFileSync(path.join(rootDir, "components/database/bank-memo-rules-section.tsx"), "utf8");
  assert.match(section, /import \{ AlertCircle, ChevronRight, ListChecks, LoaderCircle, Pencil, Plus, Trash2, X \} from "lucide-react"/);
  // 수정 버튼이 휴지통 버튼 바로 앞(옆)에 있다.
  assert.match(section, /aria-label=\{`\$\{rule\.keyword\} 규칙 수정`\}[\s\S]*?<Pencil[\s\S]*?<\/button>\s*<button[\s\S]*?aria-label=\{`\$\{rule\.keyword\} 규칙 삭제`\}[\s\S]*?<Trash2/);
  assert.match(section, /fetch\(`\/api\/bank-memo-rules\/\$\{edit\.id\}`, \{\s*method: "PATCH"/);
  assert.match(section, /category: rule\.category \?\? "식비"/);
  assert.match(section, /<CategoryChips value=\{edit\.category\}/);
  assert.match(section, /수정 저장/);
  assert.match(section, /const busy = adding \|\| rowBusy;/);
  assert.match(section, /data-pull-refresh-busy=\{busy\}/);
});

test("settings rules confirm before deleting, show a save-complete popup after adding or editing, and are titled Customize", () => {
  const section = fs.readFileSync(path.join(rootDir, "components/database/bank-memo-rules-section.tsx"), "utf8");
  assert.match(section, /<span className="font-semibold text-slate-950">Customize<\/span>/);
  assert.doesNotMatch(section, />customize</);
  assert.match(section, /<h2 id=\{`\$\{fieldId\}-title`\} className="text-xl font-semibold text-slate-950">Customize<\/h2>/);
  assert.doesNotMatch(section, />알림 메모 바꾸기</);
  // 휴지통은 바로 지우지 않고 확인 대화상자를 연다. 삭제는 대화상자의 확인에서만 한다.
  assert.match(section, /onClick=\{\(\) => setConfirmingDelete\(rule\)\}/);
  assert.doesNotMatch(section, /onClick=\{\(\) => void handleDelete/);
  assert.match(section, /<ConfirmDialog[\s\S]*?title="이 규칙을 삭제할까요\?"[\s\S]*?onConfirm=\{\(\) => \{[\s\S]*?void handleDelete\(rule\);/);
  assert.equal((section.match(/handleDelete\(/g) ?? []).length, 2, "handleDelete is declared once and called only from the dialog");
  // 추가와 수정 저장이 같은 "저장 완료" 팝업을 띄운다.
  assert.equal((section.match(/setShowSavedPopup\(true\)/g) ?? []).length, 2);
  assert.match(section, /<TransactionSaveCompletePopup\s+title="저장 완료"/);
  assert.doesNotMatch(section, /규칙을 추가했습니다|규칙을 수정했습니다/);
  // 저장 팝업은 제목만 보인다(Task 61). 설명을 null로 주면 팝업이 설명 줄을 그리지 않는다.
  assert.doesNotMatch(section, /다음에 들어오는 알림부터 적용됩니다/);
  assert.match(section, /<TransactionSaveCompletePopup\s+title="저장 완료"\s+description=\{null\}/);
  const popup = fs.readFileSync(path.join(rootDir, "components/transactions/transaction-save-complete-popup.tsx"), "utf8");
  assert.match(popup, /description\?: string \| null;/);
  assert.match(popup, /\{description && \(/);
  assert.match(popup, /description = "소비 내역이 기록되었습니다\."/);
  // 설정 탭 첫 칸이 customize이고, 그 다음이 메모 검색이다.
  const view = fs.readFileSync(path.join(rootDir, "components/database/database-view.tsx"), "utf8");
  assert.match(view, /data-pull-refresh-busy=\{[^}]*\}>\s*<BankMemoRulesSection \/>\s*<section className="space-y-3 border-t border-slate-100 pt-4">\s*<div>\s*<label htmlFor=\{`\$\{fieldId\}-search`\}/);
  assert.match(section, /return \(\s*<section>\s*<button/);
});

test("settings tab shows customize as one row with the rule count and edits rules in a sheet", () => {
  const section = fs.readFileSync(path.join(rootDir, "components/database/bank-memo-rules-section.tsx"), "utf8");
  const parent = section.slice(section.indexOf("export function BankMemoRulesSection"), section.indexOf("function BankMemoRulesSheet"));
  const sheet = section.slice(section.indexOf("function BankMemoRulesSheet"));
  // 설정 탭에는 한 줄 버튼만: 제목, 규칙 개수(불러오는 중·불러오지 못함), 누르면 시트.
  assert.match(parent, /requestApi\("\/api\/bank-memo-rules", \{ cache: "no-store" \}\)/);
  // 규칙 개수는 목록 아이콘 배지로 보이고, 화면 낭독기는 "규칙 N개"로 읽는다(Task 63).
  assert.match(parent, /\{loading \? \([\s\S]*?<LoaderCircle aria-hidden="true"[\s\S]*?불러오는 중[\s\S]*?\) : loadError \? \([\s\S]*?<AlertCircle aria-hidden="true"[\s\S]*?불러오지 못함[\s\S]*?\) : \([\s\S]*?rounded-full bg-\[var\(--accent-soft\)\][\s\S]*?<ListChecks aria-hidden="true"[\s\S]*?<span className="sr-only">규칙 <\/span>\s*\{rules\.length\}개/);
  assert.match(parent, /<ChevronRight aria-hidden="true" className="h-5 w-5 text-slate-400" \/>/);
  assert.doesNotMatch(parent, /const summary/);
  assert.match(parent, /onClick=\{\(\) => setOpen\(true\)\}[\s\S]*?aria-haspopup="dialog"/);
  assert.match(parent, /\{open && \(\s*<BankMemoRulesSheet/);
  assert.doesNotMatch(parent, /<form|<CategoryChips|<ConfirmDialog|<TransactionSaveCompletePopup/);
  // 시트는 소비 수정 시트와 같은 방식(포커스 가두기, 키보드 영역 맞춤, 시트 안 스크롤)이다.
  assert.match(sheet, /<div data-app-overlay style=\{overlayStyle\} className="absolute inset-0 z-40 flex items-end bg-slate-950\/35">/);
  assert.match(sheet, /role="dialog"\s+aria-modal="true"/);
  assert.match(sheet, /useModalDialogFocus\(\{ closeDisabled: busy, onClose: requestClose \}\)/);
  assert.match(sheet, /useKeepFocusedFieldVisible\(scrollBodyRef\)/);
  assert.match(sheet, /const \{ keyboardOpen, overlayStyle \} = useKeyboardViewport\(\);/);
  assert.match(sheet, /<form className="space-y-2" onSubmit=\{handleAdd\}>/);
  assert.match(sheet, /<ul className="space-y-2" aria-label="메모 바꾸기 규칙">/);
  // 닫기: 저장·삭제 중에는 닫지 않고, 저장하지 않은 입력이 있으면 버릴지 확인한다.
  assert.match(sheet, /function requestClose\(\) \{\s*if \(busy\) return;\s*if \(addDirty \|\| editDirty\) \{\s*setConfirmingDiscard\(true\);\s*return;\s*\}\s*onClose\(\);\s*\}/);
  assert.match(sheet, /aria-label="닫기"[\s\S]*?disabled=\{busy\}[\s\S]*?onClick=\{requestClose\}/);
  assert.match(sheet, /const addDirty = Boolean\(keyword\.trim\(\) \|\| memo\.trim\(\)\);/);
  assert.match(sheet, /edit\.category !== \(editingRule\.category \?\? "식비"\)/);
  assert.match(sheet, /<ConfirmDialog[\s\S]*?title="입력한 내용을 버릴까요\?"[\s\S]*?confirmLabel="버리기"[\s\S]*?onConfirm=\{\(\) => \{\s*setConfirmingDiscard\(false\);\s*onClose\(\);/);
  // 삭제 확인·저장 완료·버림 확인은 시트 대화상자 밖(오버레이 안)에 떠서 시트 위에 보인다.
  const dialogEnd = sheet.indexOf("      </div>\n\n      {confirmingDelete && (");
  assert.ok(dialogEnd > 0, "dialogs render after the sheet dialog closes");
  for (const marker of ["{confirmingDelete && (", "{showSavedPopup && (", "{confirmingDiscard && ("]) {
    assert.ok(sheet.indexOf(marker) > dialogEnd, marker);
  }
});

test("every date input can shrink on iPhone so side-by-side date fields do not overlap", () => {
  // iPhone Safari의 기본 날짜 칸은 appearance-none·min-w-0가 없으면 칸보다 넓어져 옆 칸과 겹친다(Task 62).
  const files = [
    "components/database/database-view.tsx",
    "components/electric/electric-view.tsx",
    "components/calendar/calendar-quick-add-sheet.tsx",
    "components/transactions/transaction-edit-sheet.tsx",
  ];
  let count = 0;
  for (const file of files) {
    const source = fs.readFileSync(path.join(rootDir, file), "utf8");
    for (const match of source.matchAll(/<input\s[^>]*?type="date"[\s\S]*?className="([^"]+)"/g)) {
      count += 1;
      assert.match(match[1], /(^|\s)appearance-none(\s|$)/, file);
      assert.match(match[1], /(^|\s)w-full(\s|$)/, file);
    }
  }
  assert.equal(count, 6, "all six date inputs are checked");
  const view = fs.readFileSync(path.join(rootDir, "components/database/database-view.tsx"), "utf8");
  assert.match(view, /<div className="grid grid-cols-\[minmax\(0,1fr\)_minmax\(0,1fr\)\] gap-3">\s*<label className="block min-w-0">\s*<span[^>]*>시작일<\/span>/);
  assert.match(view, /<label className="block min-w-0">\s*<span[^>]*>종료일<\/span>/);
  assert.equal((view.match(/type="date"[\s\S]*?className="h-11 w-full min-w-0 appearance-none /g) ?? []).length, 2);
});

test("a pending notification with a rule category opens the quick-add sheet on that category", () => {
  const sheet = fs.readFileSync(path.join(rootDir, "components/calendar/calendar-quick-add-sheet.tsx"), "utf8");
  const form = fs.readFileSync(path.join(rootDir, "components/forms/use-spending-form.ts"), "utf8");
  assert.match(sheet, /\.\.\.\(bankNotification\.category \? \{ initialCategory: bankNotification\.category \} : \{\}\)/);
  assert.match(form, /initialCategory = "식비"/);
  assert.match(form, /useState<SpendingCategory>\(initialCategory\)/);

  const { mapBankNotificationRow } = requireProject("lib/bank-notification/pending.ts");
  const base = { id: BANK_ID, kind: "card_approval", amount_vnd: "22000", spent_date: "2026-11-03", memo: "쇼피", received_at: "2026-11-03T08:55:27+00:00", raw_text: "Debit정상승인 …" };
  assert.equal(mapBankNotificationRow({ ...base, category: "생활" }).category, "생활");
  assert.equal(mapBankNotificationRow({ ...base, category: null }).category, null);
  assert.equal(mapBankNotificationRow({ ...base, category: "없는분류" }).category, null);
});

async function withExchangeRates(ratesToKrw, run) {
  const exchangeModule = requireProject("lib/fx/server-exchange-rate.ts");
  const original = exchangeModule.getCurrentExchangeRates;
  exchangeModule.getCurrentExchangeRates = async () => ({ vndToKrw: ratesToKrw.VND, status: "정상", usdToKrw: ratesToKrw.USD, usdStatus: "정상", ratesToKrw });
  try {
    return await run();
  } finally {
    exchangeModule.getCurrentExchangeRates = original;
  }
}

function patchSettings(body) {
  const { PATCH } = requireProject("app/api/settings/route.ts");
  return PATCH(new Request("http://localhost/api/settings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }));
}

test("Task 64: the electricity rate saves in zero-decimal and decimal currencies", async () => {
  const rates = { KRW: "1.00000000", VND: "0.05500000", USD: "1400.00000000", JPY: "9.20000000" };
  for (const [currency, amount, rejected] of [["VND", "4400", "44.5"], ["JPY", "30", "30.5"], ["USD", "0.25", "0.255"]]) {
    const saved = await withExchangeRates(rates, () => invokeWithSupabase(
      [{ data: { selected_currency: currency }, error: null }, { data: { id: true }, error: null }],
      () => patchSettings({ electricityRateAmount: amount, electricityRateCurrency: currency }),
    ));
    assert.equal(saved.status, 200, `${currency} ${amount} must save`);
    assert.equal(saved.payload.electricityRateAmount, amount);
    const update = saved.calls[1].ops.find(([op]) => op === "update")[1];
    assert.equal(update.electricity_rate_amount, amount);
    assert.equal(update.electricity_rate_currency, currency);

    const bad = await withExchangeRates(rates, () => invokeWithSupabase(
      [{ data: { selected_currency: currency }, error: null }],
      () => patchSettings({ electricityRateAmount: rejected, electricityRateCurrency: currency }),
    ));
    assert.equal(bad.status, 400, `${currency} ${rejected} has too many decimals`);
  }
  const settings = fs.readFileSync(path.join(rootDir, "app/api/settings/route.ts"), "utf8");
  assert.doesNotMatch(settings, /\/\^\\\\d/, "a regex literal must not escape \\d twice");
});

function patchTransaction(body) {
  const { PATCH } = requireProject("app/api/transactions/[id]/route.ts");
  return PATCH(new Request(`http://localhost/api/transactions/${CLIENT_TX_ID}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }), { params: Promise.resolve({ id: CLIENT_TX_ID }) });
}

test("Task 64: editing a transaction keeps the stored rate and currency", async () => {
  const stored = { vnd_to_krw: "0.055", input_currency: "VND", input_to_krw: "0.055" };
  const edit = (extra = {}) => ({ spentDate: "2026-11-03", category: "식비", amountVnd: "22000", amountKrw: "1210", inputCurrency: "VND", inputAmount: "22000", memo: "Shopee", ...extra });

  // 요청에 다른 환율이 와도 저장된 환율로 검증·저장한다.
  const kept = await invokeWithSupabase([{ data: stored, error: null }, { data: { id: CLIENT_TX_ID }, error: null }], () => patchTransaction(edit({ inputToKrw: "0.06" })));
  assert.equal(kept.status, 200);
  assert.equal(kept.calls[1].ops.find(([op]) => op === "update")[1].input_to_krw, "0.055");

  const recalculated = await invokeWithSupabase([{ data: stored, error: null }], () => patchTransaction(edit({ amountKrw: "1320", inputToKrw: "0.06" })));
  assert.equal(recalculated.status, 400, "amounts computed with a different rate must be rejected");
  assert.equal(recalculated.calls.length, 1, "no update after a rejected edit");

  const otherCurrency = await invokeWithSupabase([{ data: stored, error: null }], () => patchTransaction(edit({ inputCurrency: "KRW", inputAmount: "1210", amountVnd: "22000" })));
  assert.equal(otherCurrency.status, 400);
  assert.match(otherCurrency.payload.error, /입력 통화는 수정할 수 없습니다/);

  // 옛 VND 거래(input_to_krw 없음)는 저장된 vnd_to_krw를 쓴다.
  const legacy = await invokeWithSupabase([{ data: { ...stored, input_to_krw: null }, error: null }, { data: { id: CLIENT_TX_ID }, error: null }], () => patchTransaction(edit()));
  assert.equal(legacy.status, 200);
  assert.equal(legacy.calls[1].ops.find(([op]) => op === "update")[1].input_to_krw, "0.055");

  const hook = fs.readFileSync(path.join(rootDir, "components/transactions/use-transaction-edit.ts"), "utf8");
  assert.doesNotMatch(hook, /inputToKrw: editingTransaction\.inputToKrw/, "the client no longer sends a rate on edit");
});

test("Task 64: a resend whose existence check fails is not reported as saved", async () => {
  const failed = await invokeWithSupabase(
    [{ data: null, error: { code: "23505", message: "duplicate key value violates unique constraint \"transactions_pkey\"" } }, { data: null, error: { message: "network" } }],
    () => postTransaction(bankDraft({ bankNotificationId: undefined })),
  );
  assert.equal(failed.status, 500);
  assert.equal(failed.payload.transaction, undefined);

  const resent = await invokeWithSupabase(
    [{ data: null, error: { code: "23505", message: "duplicate key value violates unique constraint \"transactions_pkey\"" } }, { data: { id: CLIENT_TX_ID }, error: null }],
    () => postTransaction(bankDraft({ bankNotificationId: undefined })),
  );
  assert.equal(resent.status, 200);
  assert.equal(resent.payload.transaction.id, CLIENT_TX_ID);
});

function searchMemo(query) {
  const { GET } = requireProject("app/api/transactions/search/route.ts");
  return GET(new Request(`http://localhost/api/transactions/search?${new URLSearchParams(query).toString()}`));
}

test("Task 64: memo search matches special characters literally and ignores the input currency", async () => {
  const { toMemoLikePattern, memoMatchesKeyword } = requireProject("lib/transactions/memo-search.ts");
  assert.equal(toMemoLikePattern("50%"), "50\\%");
  assert.equal(toMemoLikePattern("a_b"), "a\\_b");
  assert.equal(toMemoLikePattern("c\\d"), "c\\\\d");
  assert.equal(toMemoLikePattern("x*y"), "x_y");
  assert.equal(memoMatchesKeyword("Grab*Food", "grab*food"), true);
  assert.equal(memoMatchesKeyword("GrabXFood", "grab*food"), false);
  assert.equal(memoMatchesKeyword(null, "a"), false);

  const row = (id, memo, input_currency) => ({ id, spent_date: "2026-11-03", category: "식비", amount_vnd: "22000", amount_krw: "1210", input_currency, input_amount: "22000", input_to_krw: "0.055", vnd_to_krw: "0.055", memo });
  const plain = await invokeWithSupabase([{ data: [row("a", "할인 50%", "VND"), row("b", "할인 50%", "USD")], error: null }], () => searchMemo({ memo: "50%", currency: "VND" }));
  assert.equal(plain.status, 200);
  assert.deepEqual(plain.payload.transactions.map((t) => t.inputCurrency), ["VND", "USD"]);
  const ops = plain.calls[0].ops;
  assert.deepEqual(ops.find(([op]) => op === "ilike"), ["ilike", "memo", "%50\\%%"]);
  assert.equal(ops.some(([op, column]) => op === "eq" && column === "input_currency"), false, "search must not filter by currency");

  const star = await invokeWithSupabase([{ data: [row("a", "Grab*Food", "VND"), row("b", "GrabXFood", "VND")], error: null }], () => searchMemo({ memo: "Grab*Food" }));
  assert.deepEqual(star.payload.transactions.map((t) => t.id), ["a"]);
  assert.deepEqual(star.calls[0].ops.find(([op]) => op === "ilike"), ["ilike", "memo", "%Grab_Food%"]);

  // 검색 요청(memo 파라미터)·늦게 도착한 응답 무시·빈 검색어 비우기는 controller hook 동작 테스트(Task 93)가 확인한다.
});

test("Task 65: clearing the memo search drops results and Enter saves the electricity rate", () => {
  const view = fs.readFileSync(path.join(rootDir, "components/database/database-view.tsx"), "utf8");
  const searchHook = fs.readFileSync(path.join(rootDir, "components/database/use-transaction-search.ts"), "utf8");
  const clear = searchHook.match(/function clearSearch\(\) \{([\s\S]*?)\n  \}/);
  assert.ok(clear, "clearSearch exists");
  assert.match(clear[1], /searchRequestSeq\.current \+= 1/);
  assert.match(clear[1], /setSearchResults\(\[\]\)/);
  assert.match(clear[1], /setSearchSubmitted\(false\)/);
  assert.match(clear[1], /setSearching\(false\)/);
  assert.match(view, /type="search"[\s\S]*?if \(!nextQuery\) \{\s*clearSearch\(\);\s*return;/, "emptying the search box (x button) clears results");

  const electric = fs.readFileSync(path.join(rootDir, "components/electric/electric-view.tsx"), "utf8");
  const rateForm = electric.match(/<form\s+className="flex min-w-0 items-center gap-2"([\s\S]*?)<\/form>/);
  assert.ok(rateForm, "rate input sits in its own form");
  assert.match(rateForm[1], /event\.preventDefault\(\);\s*if \(rateSaving \|\| !isEditingRate\) return;\s*void saveElectricityRate\(\);/);
  assert.match(rateForm[1], /aria-label="kWh당 전기 요금"/);
  assert.match(rateForm[1], /enterKeyHint="done"/);
  assert.match(rateForm[1], /isComposing/);
  assert.match(rateForm[1], /type="submit"\s+disabled=\{rateSaving \|\| !isEditingRate\}/);
  assert.match(rateForm[1], /type="button"[\s\S]*?수정/, "the edit button does not submit");
  assert.equal((rateForm[1].match(/type="submit"/g) ?? []).length, 1);
});

test("Task 84: the rate keeper refreshes on open, reuses rates under 60s for saving and refetches older ones", async () => {
  const { createRateKeeper, RATE_REFRESH_AFTER_MS } = requireProject("lib/client/rate-keeper.ts");
  assert.equal(RATE_REFRESH_AFTER_MS, 60_000);
  let clock = 1_000_000;
  let fetches = 0;
  let nextRate = "0.0056";
  let fail = false;
  const pending = [];
  const states = [];
  const keeper = createRateKeeper({
    now: () => clock,
    onChange: (state) => states.push(state),
    fetchRates: () => { fetches += 1; return new Promise((resolve, reject) => pending.push(() => (fail ? reject(new Error("offline")) : resolve({ ratesToKrw: { VND: nextRate, KRW: "1" }, status: "정상", stale: false })))); },
  });
  const settle = async () => { pending.splice(0).forEach((run) => run()); await new Promise((resolve) => setImmediate(resolve)); };

  // 첫 조회 전 열기는 첫 조회를 기다린다(중복 조회 없음). 첫 조회 중 저장은 그 결과를 쓴다.
  keeper.refreshOnOpen();
  assert.equal(fetches, 0);
  const first = keeper.refresh();
  keeper.refreshOnOpen();
  const savingDuringFirst = keeper.ratesForSaving();
  assert.equal(fetches, 1, "in-flight request is shared");
  assert.equal(states.at(-1).refreshing, true);
  await settle();
  assert.equal((await first).ratesToKrw.VND, "0.0056");
  assert.equal((await savingDuringFirst).ratesToKrw.VND, "0.0056");
  assert.equal(states.at(-1).refreshing, false);

  // 60초 이내 저장: 다시 받지 않는다.
  clock += RATE_REFRESH_AFTER_MS - 1;
  assert.equal((await keeper.ratesForSaving()).ratesToKrw.VND, "0.0056");
  assert.equal(fetches, 1);
  keeper.refreshIfOld();
  assert.equal(fetches, 1, "resume within 60s does not refetch");

  // 열기는 60초와 상관없이 조회한다.
  nextRate = "0.0057";
  keeper.refreshOnOpen();
  assert.equal(fetches, 2);
  await settle();

  // 60초를 넘긴 저장: 새로 받은 환율을 돌려준다.
  clock += RATE_REFRESH_AFTER_MS;
  nextRate = "0.0058";
  const saving = keeper.ratesForSaving();
  assert.equal(fetches, 3);
  await settle();
  assert.equal((await saving).ratesToKrw.VND, "0.0058");

  // 오래된 환율에서 조회 실패: 옛 환율로 저장하지 않고 null.
  clock += RATE_REFRESH_AFTER_MS;
  fail = true;
  const failed = keeper.ratesForSaving();
  await settle();
  assert.equal(await failed, null);
  assert.equal(states.at(-1).snapshot.ratesToKrw.VND, "0.0058", "kept rates stay for display");

  // 화면 연결: 입력 시트·전기 탭은 열 때 조회하고, 저장은 ratesForSaving()의 환율로 한다.
  const form = fs.readFileSync(path.join(rootDir, "components/forms/use-spending-form.ts"), "utf8");
  assert.match(form, /useEffect\(\(\) => \{\s*refreshRatesOnOpen\(\);\s*\}, \[refreshRatesOnOpen\]\);/);
  assert.match(form, /const rates = await ratesForSaving\(\);/);
  assert.match(form, /inputToKrw: saveInputToKrw,\s*vndToKrw: saveVndToKrw,/);
  assert.doesNotMatch(form, /!ratePending && Boolean/, "the save button is not blocked while rates refresh");
  // 오프라인 저장은 환율을 쓰지 않으므로 환율 조회보다 앞에 있다.
  assert.ok(form.indexOf("await saveToOutbox();\n      } catch") < form.indexOf("await ratesForSaving()"));
  const provider = fs.readFileSync(path.join(rootDir, "components/settings/app-settings-provider.tsx"), "utf8");
  assert.match(provider, /document\.visibilityState === "visible"\) rateKeeper\.refreshIfOld\(\);/);
});

test("Task 67: emptied month inputs keep the current month", () => {
  for (const file of ["components/calendar/calendar-view.tsx", "components/analytics/analytics-view.tsx"]) {
    const source = fs.readFileSync(path.join(rootDir, file), "utf8");
    const monthInput = source.match(/type="month"[\s\S]*?onChange=\{\(event\) => \{([\s\S]*?)\n              \}\}/);
    assert.ok(monthInput, `${file} month input`);
    assert.match(monthInput[1], /isMonthValue\(event\.target\.value\)/, `${file} checks the value`);
    assert.ok(monthInput[1].indexOf("isMonthValue") < monthInput[1].indexOf("setMonth("), `${file} checks before setting`);
  }
  const { isMonthValue } = requireProject("lib/calendar/date.ts");
  assert.equal(isMonthValue(""), false);
  assert.equal(isMonthValue("2026-11"), true);
});

test("Task 67: the calendar refreshes today and the month after resuming", () => {
  const { buildCalendarDays, getTodayDateValue } = requireProject("lib/calendar/date.ts");
  assert.equal(getTodayDateValue(new Date(2026, 10, 4, 23, 59)), "2026-11-04");
  const days = buildCalendarDays("2026-11", "2026-11-05");
  assert.deepEqual(days.filter((day) => day.isToday).map((day) => day.date), ["2026-11-05"]);
  assert.equal(buildCalendarDays("2026-10", "2026-11-05").filter((day) => day.isToday && day.isCurrentMonth).length, 0);

  const view = fs.readFileSync(path.join(rootDir, "components/calendar/calendar-view.tsx"), "utf8");
  assert.match(view, /const days = useMemo\(\(\) => buildCalendarDays\(month, today\), \[month, today\]\);/);
  const resume = view.match(/const handleVisibilityChange = \(\) => \{([\s\S]*?)\n    \};/);
  assert.ok(resume, "visibility handler");
  assert.match(resume[1], /if \(nextToday !== today\) \{\s*setToday\(nextToday\);/);
  assert.match(resume[1], /if \(selectedDate === today\) setSelectedDate\(nextToday\);/);
  assert.match(resume[1], /if \(month === today\.slice\(0, 7\) && nextToday\.slice\(0, 7\) !== month\) \{\s*setMonth\(nextToday\.slice\(0, 7\)\);/);
  assert.match(resume[1], /if \(hiddenFor >= RESUME_RELOAD_AFTER_MS\) void reloadMonth\(\);/);
  assert.match(view, /const RESUME_RELOAD_AFTER_MS = 60_000;/);
});

test("Task 67: offline sync answers 503 for a missing rate and 400 for an amount it cannot convert", async () => {
  const fxModule = requireProject("lib/fx/server-exchange-rate.ts");
  const original = fxModule.getCurrentExchangeRates;
  const { POST } = requireProject("app/api/transactions/offline-sync/route.ts");
  const draft = (extra = {}) => ({
    clientTransactionId: "2e5c5470-a194-4a70-98cf-9a38d253c2c3",
    spentDate: "2026-11-04",
    category: "식비",
    inputCurrency: "VND",
    inputAmount: "100000",
    memo: null,
    queuedAt: "2026-11-04T10:00:00.000Z",
    ...extra,
  });
  const sync = (body) => POST(new Request("http://localhost/api/transactions/offline-sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }));
  try {
    fxModule.getCurrentExchangeRates = async () => ({ vndToKrw: "0.055", ratesToKrw: { VND: "0.055", KRW: "1" }, status: "정상" });
    const missing = await invokeWithSupabase([{ data: null, error: null }], () => sync(draft({ inputCurrency: "USD", inputAmount: "10" })));
    assert.equal(missing.status, 503);
    assert.equal(missing.calls.some((call) => call.ops.some(([op]) => op === "insert")), false);

    const tiny = await invokeWithSupabase([{ data: null, error: null }], () => sync(draft({ inputAmount: "1" })));
    assert.equal(tiny.status, 400, "1 VND rounds to 0 KRW and cannot be stored");
    assert.match(tiny.payload.error, /환산할 수 없어/);
    assert.equal(tiny.calls.some((call) => call.ops.some(([op]) => op === "insert")), false);

    const saved = await invokeWithSupabase([{ data: null, error: null }, { data: null, error: null }], () => sync(draft()));
    assert.equal(saved.status, 201);
    const insert = saved.calls[1].ops.find(([op]) => op === "insert")[1];
    assert.equal(insert.amount_vnd, "100000");
    assert.equal(insert.amount_krw, "5500");
  } finally {
    fxModule.getCurrentExchangeRates = original;
  }
});

test("Task 67: a rejected offline item does not block the items after it", async () => {
  const source = fs.readFileSync(path.join(rootDir, "public/sw.js"), "utf8");
  const listeners = new Map();
  const messages = [];
  const store = new Map([
    ["a", { clientTransactionId: "a", queuedAt: "2026-11-04T01:00:00.000Z" }],
    ["b", { clientTransactionId: "b", queuedAt: "2026-11-04T02:00:00.000Z" }],
    ["c", { clientTransactionId: "c", queuedAt: "2026-11-04T03:00:00.000Z" }],
  ]);
  const fakeIndexedDb = {
    open() {
      const request = {};
      setTimeout(() => {
        request.result = {
          close() {},
          transaction() {
            const transaction = {
              objectStore: () => ({
                getAll: () => respond(transaction, () => [...store.values()]),
                delete: (key) => respond(transaction, () => { store.delete(key); }),
              }),
            };
            return transaction;
          },
        };
        request.onsuccess();
      });
      return request;
    },
  };
  function respond(transaction, compute) {
    const request = {};
    setTimeout(() => {
      request.result = compute();
      request.onsuccess?.();
      transaction.oncomplete?.();
    });
    return request;
  }
  const posted = [];
  vm.runInNewContext(source, {
    Request,
    Response,
    URL,
    caches: {},
    fetch: async (_url, options) => {
      const item = JSON.parse(options.body);
      posted.push(item.clientTransactionId);
      if (item.clientTransactionId === "a") {
        return Response.json({ error: "금액을 원화·동으로 환산할 수 없어 저장하지 못했습니다." }, { status: 400 });
      }
      return Response.json({ clientTransactionId: item.clientTransactionId, status: "saved" }, { status: 201 });
    },
    indexedDB: fakeIndexedDb,
    self: {
      addEventListener: (type, listener) => listeners.set(type, listener),
      clients: { matchAll: async () => [{ postMessage: (message) => messages.push(message) }] },
      location: { origin: "https://example.test" },
    },
  });

  let done;
  listeners.get("sync")({ tag: "rhojoonviet-sync-transactions", waitUntil: (promise) => { done = promise; } });
  await done;
  assert.deepEqual(posted, ["a", "b", "c"]);
  assert.deepEqual([...store.keys()], ["a"], "the rejected item stays for the user to review");
  assert.ok(messages.some((message) => message.type === "TRANSACTIONS_SYNCED" && message.synced === 2));
  assert.ok(messages.some((message) => message.type === "OUTBOX_REJECTED" && message.rejected === 1));

  const outbox = fs.readFileSync(path.join(rootDir, "lib/pwa/transaction-outbox.ts"), "utf8");
  assert.match(outbox, /if \(response\.status === 400 && !response\.redirected && contentType\.includes\("application\/json"\)\) \{[\s\S]*?rejected\.push\(\{ item, reason:[\s\S]*?continue;\s*\}/);
  assert.match(outbox, /export async function discardPendingTransaction\(clientTransactionId: string\)/);

  const provider = fs.readFileSync(path.join(rootDir, "components/pwa/pwa-provider.tsx"), "utf8");
  assert.match(provider, /setRejectedTransactions\(result\.rejected\);/);
  assert.match(provider, /event\.data\?\.type === "OUTBOX_REJECTED"\) \{[\s\S]*?void retryPending\(\);/);

  const banner = fs.readFileSync(path.join(rootDir, "components/pwa/pwa-status-banner.tsx"), "utf8");
  assert.match(banner, /window\.confirm\([\s\S]*?\)\) \{\s*void discardRejectedTransaction\(entry\.item\.clientTransactionId\);/, "items are removed only after confirmation");
  assert.match(banner, /\{entry\.reason\}/, "the server's reason is shown");
});

test("Task 68: the electric tab saves with the provider's fresh rate and refreshes today on resume", () => {
  const view = fs.readFileSync(path.join(rootDir, "components/electric/electric-view.tsx"), "utf8");
  assert.doesNotMatch(view, /apiExchangeRateProvider|getVndKrwRate|setQuote/, "no rate fetched once at mount");
  assert.match(view, /useEffect\(\(\) => \{\s*refreshRatesOnOpen\(\);\s*\}, \[refreshRatesOnOpen\]\);/, "showing the tab refreshes rates");
  assert.match(view, /const canSave = Boolean\(readingDate && meterValue && hasVndRate && /);
  // 저장 직전 환율로 저장하는지는 controller hook 동작 테스트(Task 92)가 확인한다.
  assert.match(view, /useElectricMutations\(\{\s*electricQuery,\s*ratesForSaving,/);
  assert.match(view, /const \[todayValue, setTodayValue\] = useState\(today\);/);
  assert.match(view, /setReadingDate\(\(current\) => current === todayValue \? nextToday : current\);/, "only an untouched default date moves to the new today");
  assert.match(view, /hiddenFor >= RESUME_RELOAD_AFTER_MS\) \{\s*void reloadReadings\(\);/);
  assert.match(view, /readingDate !== todayValue\)\}/);
  assert.match(view, /\{selectedCurrency\} \/ kWh<\/span>/);
  assert.doesNotMatch(view, /\/ kW</);
  assert.match(view, /\{formatDateLabel\(reading\.readingDate\)\}/);
});

test("Task 69: the selected day shows its count and total, done messages fade, and search results show labeled dates", () => {
  const calendar = fs.readFileSync(path.join(rootDir, "components/calendar/calendar-view.tsx"), "utf8");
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
  assert.match(view, /\{hasDisplayData && averageLine && \(/, "Task 72 replaced the labeled line with the compact average line");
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
  assert.doesNotMatch(analytics, /일평균 \$\{/);

  const calendar = fs.readFileSync(path.join(rootDir, "components/calendar/calendar-view.tsx"), "utf8");
  assert.match(calendar, /const secondaryCurrency = currency === "KRW" \? \(selectedCurrency === "KRW" \? null : selectedCurrency\) : "KRW";/);
  assert.match(calendar, /sumTransactions\(selectedTransactions, secondaryCurrency, ratesToKrw\)/);
  assert.match(calendar, /` \/ \$\{formatFullAmount\(selectedSecondaryTotal, secondaryCurrency\)\}`/);
  assert.match(calendar, /onDeleted: async \(\) => \{[\s\S]*?setSaveCompleteAction\("deleted"\);\s*await query\.reload\(\);/, "popup first, then reload");
  assert.doesNotMatch(calendar, /setEditMessage\("삭제 완료"\)/);
  assert.match(calendar, /saveCompleteAction === "deleted" \? "삭제 완료"/);
  assert.match(calendar, /saveCompleteAction === "deleted" \? \{ icon: Trash2, tone: "danger" as const \} : \{\}/);

  const popup = fs.readFileSync(path.join(rootDir, "components/transactions/transaction-save-complete-popup.tsx"), "utf8");
  assert.match(popup, /icon: Icon = Check,/, "save and update keep the check icon");
  assert.match(popup, /<Icon aria-hidden="true"/);
});

test("Task 72: analytics and electric deletes also confirm with the delete popup", () => {
  const analytics = fs.readFileSync(path.join(rootDir, "components/analytics/analytics-view.tsx"), "utf8");
  assert.match(analytics, /onDeleted: async \(\) => \{[\s\S]*?setCompleteAction\("deleted"\);\s*await query\.reload\(\);/);
  assert.doesNotMatch(analytics, /setEditMessage\("삭제 완료"\)/);
  assert.match(analytics, /\{completeAction === "deleted" && \(\s*<TransactionSaveCompletePopup\s*title="삭제 완료"[\s\S]*?icon=\{Trash2\}\s*tone="danger"\s*onClose=\{\(\) => setCompleteAction\(null\)\}/);

  const electric = fs.readFileSync(path.join(rootDir, "components/electric/electric-view.tsx"), "utf8");
  // 삭제 성공 → "deleted" 완료 팝업(위쪽 문구 아님)은 controller hook 동작 테스트(Task 92)가 확인한다.
  assert.doesNotMatch(electric, /message: "삭제 완료"/);
  assert.match(electric, /saveCompleteAction === "deleted" \? "삭제 완료"/);
  assert.match(electric, /"계량기 기록이 삭제되었습니다\."/);
  assert.match(electric, /saveCompleteAction === "deleted" \? \{ icon: Trash2, tone: "danger" as const \} : \{\}/);
});

test("Task 73: red delete icon, no delete warning copy, month and category totals in two currencies, full daily averages", () => {
  const popup = fs.readFileSync(path.join(rootDir, "components/transactions/transaction-save-complete-popup.tsx"), "utf8");
  assert.match(popup, /tone = "default",/, "save and update keep the accent icon");
  assert.match(popup, /tone === "danger" \? "bg-red-50 text-red-600" : "bg-\[var\(--accent-soft\)\] text-\[var\(--accent-strong\)\]"/);

  const dialog = fs.readFileSync(path.join(rootDir, "components/ui/confirm-dialog.tsx"), "utf8");
  assert.match(dialog, /description\?: string;/);
  assert.match(dialog, /\{description && <p id=\{descriptionId\}/);
  assert.match(dialog, /aria-describedby=\{description \? descriptionId : detailsId\}/);
  const editSheet = fs.readFileSync(path.join(rootDir, "components/transactions/transaction-edit-sheet.tsx"), "utf8");
  const electric = fs.readFileSync(path.join(rootDir, "components/electric/electric-view.tsx"), "utf8");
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
  assert.match(calendar, /\{formatFullAmount\(monthTotal, currency\)\}\s*<\/p>\s*\{secondaryCurrency && monthSecondaryTotal !== null && \(\s*<p data-month-secondary-total className="mt-1 text-xs text-white\/80">\s*\{formatFullAmount\(monthSecondaryTotal, secondaryCurrency\)\}/, "same style as the analytics average line, right under the month total");
  const analytics = fs.readFileSync(path.join(rootDir, "components/analytics/analytics-view.tsx"), "utf8");
  assert.match(analytics, /<p data-analytics-comparison className="mt-1 text-xs text-white\/80">/, "month total second line copies this style");
  assert.match(analytics, /const selectedCategoryTotal = sumTransactions\(selectedTransactions, currency, ratesToKrw\);/);
  assert.match(analytics, /<span data-category-detail-total className="ml-3 shrink-0 text-xs font-semibold text-slate-600">\s*\{selectedTransactions\.length\}건 · \{formatFullAmount\(selectedCategoryTotal, currency\)\}\s*\{secondaryCurrency && selectedCategorySecondaryTotal !== null && ` \/ \$\{formatFullAmount\(selectedCategorySecondaryTotal, secondaryCurrency\)\}`\}/);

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
  const onlyRent = renderAnalyticsForQuery({ ...base, transactions: [tx("rent", "주거", "31000000", "1612000")] });
  const rentLine = onlyRent.nodes.find((node) => node.props && node.props["data-analytics-comparison"]);
  assert.equal([rentLine.props.children].flat().join(""), "0 VND / 0 KRW");

  const analytics = fs.readFileSync(path.join(rootDir, "components/analytics/analytics-view.tsx"), "utf8");
  assert.match(analytics, /const DAILY_AVERAGE_EXCLUDED_CATEGORY: SpendingCategory = "주거";/);
  assert.match(analytics, /getDailyAverage\(sumTransactions\(averageTransactions, currency, ratesToKrw\), elapsedDays, currency\)/);

  const calculator = fs.readFileSync(path.join(rootDir, "components/forms/exchange-calculator.tsx"), "utf8");
  assert.match(calculator, /<div className="flex items-center justify-between gap-3 rounded-md bg-\[var\(--accent-soft\)\] px-3 py-3">/, "label block is vertically centered in the card");
  assert.match(calculator, /<span className="whitespace-nowrap text-lg font-semibold text-\[var\(--accent-strong\)\]">환율 상태<\/span>\s*<button/, "label and button on one row; text-lg line height 28px");
  assert.match(calculator, /<RefreshCw\s*aria-hidden="true"\s*className=\{refreshingRates \? "h-4 w-4 animate-spin/);
  assert.match(calculator, /<span className="w-full rounded-md bg-white px-2 py-1 text-center">/, "status badge is text-sm + py-1 = 28px");
});

test("Task 75: analytics edits confirm with the update popup, daily average keeps 기타, comparison leftovers are gone", () => {
  const analytics = fs.readFileSync(path.join(rootDir, "components/analytics/analytics-view.tsx"), "utf8");
  assert.match(analytics, /onSaved: async \(\{ next \}\) => \{\s*\/\/[^\n]*\n\s*setCompleteAction\("updated"\);/, "popup first, then reload or month move");
  assert.doesNotMatch(analytics, /setEditMessage\("수정 완료"\)/);
  assert.match(analytics, /\{completeAction === "updated" && \(\s*<TransactionSaveCompletePopup\s*title="수정 완료"\s*description="소비 내역이 수정되었습니다\."\s*onClose=\{\(\) => setCompleteAction\(null\)\}/, "same copy and check icon as the calendar");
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

function createQuickRegisterHarness({ fetchResponse, online = true }) {
  const hooks = [];
  let index = 0;
  const pendingEffects = [];
  const sameDeps = (left, right) => left && right && left.length === right.length && left.every((value, offset) => value === right[offset]);
  const settings = { loadingSettings: false, refreshingRates: false, rateStatus: "정상", ratesToKrw: { VND: "0.0056" }, refreshCalls: 0 };
  settings.ratesForSaving = () => { settings.refreshCalls += 1; return settings.nextRates ?? Promise.resolve({ ratesToKrw: settings.ratesToKrw, status: settings.rateStatus, stale: false }); };
  const requests = [];
  const cache = { applied: [], invalidated: 0 };
  const events = [];
  const gateway = loadSaveGatewayModule({
    cache,
    fetch: async (url, init) => { requests.push({ url, body: JSON.parse(init.body) }); return fetchResponse(requests.length); },
  });
  const react = {
    useState: (initial) => {
      const slot = index++;
      if (!(slot in hooks)) hooks[slot] = initial;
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
      if (deps === undefined || !sameDeps(hooks[slot]?.deps, deps)) {
        hooks[slot] = { deps };
        pendingEffects.push(callback);
      }
    },
  };
  const context = vm.createContext({
    exports: {}, crypto: { randomUUID: () => "11111111-1111-4111-8111-111111111111" },
    navigator: { onLine: online },
    require: (request) => {
      if (request.includes("transaction-save-gateway")) return gateway;
      if (request === "react") return react;
      if (request.includes("pwa-provider")) return { usePwa: () => ({ isOnline: online }) };
      if (request.includes("app-settings-provider")) return { useAppSettings: () => settings };
      if (request.includes("transaction-cache")) {
        return { applyTransactionToCache: (row) => cache.applied.push(row), invalidateMonthlyTransactionsCache: () => { cache.invalidated += 1; } };
      }
      return requireProject(request.slice(2));
    },
  });
  vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(rootDir, "components/calendar/use-bank-notification-quick-register.ts"), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }, fileName: "use-bank-notification-quick-register.ts",
  }).outputText, context);
  const options = {
    onRegistered: (id, date) => events.push(["registered", id, date]),
    onUnavailable: (id, message) => events.push(["unavailable", id, message]),
    onError: (message) => events.push(["error", message]),
  };
  const render = () => {
    index = 0;
    const value = context.exports.useBankNotificationQuickRegister(options);
    pendingEffects.splice(0).forEach((effect) => effect());
    return value;
  };
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  return { cache, events, flush, render, requests, settings };
}

const quickNotification = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  kind: "account_withdrawal",
  amountVnd: "100000",
  spentDate: "2026-11-05",
  memo: " 집세 ",
  category: "주거",
  receivedAt: "2026-11-05T01:00:00Z",
  rawText: "계좌번호 **1234 출금- VND 100,000.",
};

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
  const view = fs.readFileSync(path.join(rootDir, "components/calendar/calendar-view.tsx"), "utf8");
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
  vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(rootDir, "components/forms/use-exchange-calculator.ts"), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }, fileName: "use-exchange-calculator.ts",
  }).outputText, context);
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
  vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(rootDir, "components/electric/use-electric-readings.ts"), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }, fileName: "use-electric-readings.ts",
  }).outputText, context);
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
  const view = fs.readFileSync(path.join(rootDir, "components/electric/electric-view.tsx"), "utf8");
  assert.match(view, /data-electric-month-nav="previous"[\s\S]*?\{viewedMonth \?\? "이번 달"\} 요약[\s\S]*?data-electric-month-nav="next"/);
  assert.match(view, /disabled=\{monthNavDisabled \|\| \(viewedMonth \?\? ""\) >= lastMonth\}/);
  assert.match(view, /const lastMonth = \[todayValue\.slice\(0, 7\), electricQuery\.latestMonth \?\? ""\]\.sort\(\)\.at\(-1\)/);
  assert.match(view, /placeholder=\{latestMeterHint \|\| "0"\}/);
  assert.match(view, /placeholder:text-slate-400/);
  assert.doesNotMatch(view, /setMeterValue\(electricQuery\.latestReading/, "the hint never becomes the value");
  assert.equal((view.match(/className="grid h-11 w-11 shrink-0 place-items-center rounded-md text-slate-600/g) ?? []).length, 2, "44px targets");
});

// 조회 hook·컴포넌트를 가짜 React로 실행한다(Task 96). JSX는 그리지 않고 Provider value만 잡는다.
function createQueryHookRunner(file, exportName, { fetchResponse, env = "production" }) {
  const hooks = [];
  let index = 0;
  const pendingEffects = [];
  const requests = [];
  let providedValue;
  const sameDeps = (left, right) => left && right && left.length === right.length && left.every((value, offset) => value === right[offset]);
  const react = {
    createContext: () => ({ Provider: "Provider" }),
    useContext: () => null,
    useId: () => "id",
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
    useMemo: (factory, deps) => {
      const slot = index++;
      if (!sameDeps(hooks[slot]?.deps, deps)) hooks[slot] = { deps, value: factory() };
      return hooks[slot].value;
    },
    useEffect: (callback, deps) => {
      const slot = index++;
      if (!sameDeps(hooks[slot]?.deps, deps)) { hooks[slot] = { deps }; pendingEffects.push(callback); }
    },
  };
  const jsx = (type, props) => { if (type === "Provider") providedValue = props.value; return null; };
  const context = vm.createContext({
    exports: {}, Promise, AbortController,
    process: { env: { NODE_ENV: env } },
    document: { visibilityState: "visible", addEventListener: () => {}, removeEventListener: () => {} },
    window: { setTimeout: (callback) => { Promise.resolve().then(callback); return 1; }, clearTimeout: () => {}, localStorage: createFakeStorage() },
    fetch: async (url, init = {}) => {
      requests.push({ url, method: init.method ?? "GET", body: init.body ? JSON.parse(init.body) : undefined });
      return fetchResponse(url, init, requests.length);
    },
  });
  const stub = new Proxy({}, { get: (_target, name) => (name === "__esModule" ? false : () => null) });
  context.require = (request) => {
    if (request === "react") return react;
    if (request === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "Fragment" };
    if (request === "@/lib/client/api-request") return compileApiRequestIn(context);
    if (request === "lucide-react" || request.startsWith("@/components/")) return stub;
    return requireProject(request.slice(2));
  };
  vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(rootDir, file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX }, fileName: path.basename(file),
  }).outputText, context);
  const render = () => {
    index = 0;
    const value = context.exports[exportName]({ children: null });
    pendingEffects.splice(0).forEach((effect) => effect());
    return value ?? providedValue;
  };
  const settle = async () => {
    for (let round = 0; round < 6; round += 1) {
      await new Promise((resolve) => setImmediate(resolve));
      render();
    }
    return render();
  };
  return { render, settle, requests, state: () => hooks.filter((hook) => !(hook && typeof hook === "object" && "deps" in hook)) };
}

test("Task 96: lookup hooks read error bodies safely (HTML error, no response, 2xx without data)", async () => {
  const englishError = /Unexpected token|Failed to fetch|Load failed|JSON/;
  const fakeFetch = (response) => (response === NETWORK_FAILURE ? () => { throw new TypeError("Failed to fetch"); } : () => response);

  // 달력·분석 월 조회: 화면 문구로 실패하고, 2xx인데 거래 목록이 없으면 실패다.
  for (const [label, response, expected] of [
    ["html 500", htmlResponse(500), "분석 조회 실패"],
    ["server message", jsonResponse(500, { error: "서버 문구" }), "서버 문구"],
    ["no response", NETWORK_FAILURE, "분석 조회 실패"],
    ["2xx html", htmlResponse(200), "분석 조회 실패"],
    ["2xx without transactions", jsonResponse(200, { supabaseConfigured: true }), "분석 조회 실패"],
  ]) {
    const harness = createMonthlyQueryHarness(fakeFetch(response));
    harness.render(analyticsQueryOptions());
    await flushLogout();
    await flushLogout();
    const query = harness.render();
    assert.equal(query.error, expected, label);
    assert.equal(query.hasData, false, label);
  }

  // 전기 조회
  for (const [label, response, expected] of [
    ["html 500", htmlResponse(500), "전기 데이터를 불러오지 못했습니다."],
    ["server message", jsonResponse(503, { error: "Supabase 설정이 필요합니다." }), "Supabase 설정이 필요합니다."],
    ["no response", NETWORK_FAILURE, "전기 데이터를 불러오지 못했습니다."],
    ["2xx without readings", jsonResponse(200, {}), "전기 데이터를 불러오지 못했습니다."],
  ]) {
    const harness = createQueryHookRunner("components/electric/use-electric-readings.ts", "useElectricReadings", { fetchResponse: fakeFetch(response) });
    harness.render();
    const hook = await harness.settle();
    assert.equal(hook.error, expected, label);
    assert.equal(hook.data, null, label);
    assert.equal(hook.loading, false, label);
  }

  // 분류 대기 알림: 실패해도 이미 보이는 목록은 그대로 둔다. 401은 목록만 비운다.
  const notification = { id: "n-1", kind: "card_approval", amountVnd: "22000", spentDate: "2026-11-03", memo: "합성", receivedAt: "2026-11-03T09:00:00+00:00", rawText: "합성" };
  for (const [label, response] of [["html 500", htmlResponse(500)], ["no response", NETWORK_FAILURE], ["2xx html", htmlResponse(200)], ["2xx without list", jsonResponse(200, {})]]) {
    const harness = createQueryHookRunner("components/calendar/use-bank-notifications.ts", "useBankNotifications", {
      fetchResponse: (_url, _init, count) => (count === 1 ? jsonResponse(200, { notifications: [notification] }) : fakeFetch(response)()),
    });
    harness.render();
    let hook = await harness.settle();
    assert.equal(hook.notifications.length, 1, label);
    await hook.reload();
    hook = harness.render();
    assert.equal(hook.error, "분류 대기 알림을 불러오지 못했습니다.", label);
    assert.equal(hook.notifications.length, 1, `${label}: keeps the visible list`);
  }
  {
    const harness = createQueryHookRunner("components/calendar/use-bank-notifications.ts", "useBankNotifications", { fetchResponse: () => htmlResponse(401) });
    harness.render();
    const hook = await harness.settle();
    assert.equal(hook.error, "");
    assert.equal(hook.notifications.length, 0);
  }

  // 알림 메모 바꾸기 목록: state 순서는 rules, loading, loadError.
  for (const [label, response, expected] of [
    ["html 500", htmlResponse(500), "메모 바꾸기 규칙을 불러오지 못했습니다."],
    ["server message", jsonResponse(500, { error: "서버 문구" }), "서버 문구"],
    ["no response", NETWORK_FAILURE, "메모 바꾸기 규칙을 불러오지 못했습니다."],
    ["2xx without rules", jsonResponse(200, {}), "메모 바꾸기 규칙을 불러오지 못했습니다."],
  ]) {
    const harness = createQueryHookRunner("components/database/bank-memo-rules-section.tsx", "BankMemoRulesSection", { fetchResponse: fakeFetch(response) });
    harness.render();
    await harness.settle();
    const [rules, loading, loadError] = harness.state();
    assert.equal(rules.length, 0, label);
    assert.equal(loading, false, label);
    assert.equal(loadError, expected, label);
  }
  {
    const harness = createQueryHookRunner("components/database/bank-memo-rules-section.tsx", "BankMemoRulesSection", {
      fetchResponse: () => jsonResponse(200, { rules: [{ id: "r-1", keyword: "GRAB", memo: "택시", category: "교통" }], supabaseConfigured: true }),
    });
    harness.render();
    await harness.settle();
    const [rules, loading, loadError] = harness.state();
    assert.equal(rules.length, 1);
    assert.equal(loading, false);
    assert.equal(loadError, null);
  }

  // 설정 조회: 화면 문구로 실패하고, 2xx인데 환율이 없으면 실패다.
  const settingsOk = { selectedCurrency: "PHP", supabaseConfigured: true, status: "정상", stale: false, vndToKrw: "0.0556", usdToKrw: "1420.5", ratesToKrw: { PHP: "25.3", USD: "1420.5" } };
  for (const [label, response, expected] of [
    ["html 500", htmlResponse(500), "설정을 불러오지 못했습니다."],
    ["server message", jsonResponse(503, { error: "설정과 환율 정보를 불러오지 못했습니다." }), "설정과 환율 정보를 불러오지 못했습니다."],
    ["no response", NETWORK_FAILURE, "설정을 불러오지 못했습니다."],
    ["2xx html", htmlResponse(200), "설정을 불러오지 못했습니다."],
    ["2xx without rates", jsonResponse(200, { selectedCurrency: "PHP" }), "설정을 불러오지 못했습니다."],
  ]) {
    const harness = createQueryHookRunner("components/settings/app-settings-provider.tsx", "AppSettingsProvider", { fetchResponse: fakeFetch(response) });
    harness.render();
    const value = await harness.settle();
    assert.equal(value.settingsError, expected, label);
    assert.equal(value.loadingSettings, false, label);
    assert.doesNotMatch(value.settingsError, englishError, label);
  }

  // 통화 변경(쓰기): 2xx면 저장으로 보고, 본문이 없으면 요청한 통화를 쓴다. 실패는 화면 문구.
  for (const [label, patchResponse, outcome] of [
    ["2xx", jsonResponse(200, { selectedCurrency: "USD" }), "USD"],
    ["2xx html", htmlResponse(200), "USD"],
    ["html 500", htmlResponse(500), "통화 설정을 저장하지 못했습니다."],
    ["server message", jsonResponse(409, { error: "통화 설정이 변경되었습니다." }), "통화 설정이 변경되었습니다."],
    ["no response", NETWORK_FAILURE, "통화 설정을 저장하지 못했습니다."],
  ]) {
    const harness = createQueryHookRunner("components/settings/app-settings-provider.tsx", "AppSettingsProvider", {
      fetchResponse: (_url, init) => (init.method === "PATCH" ? fakeFetch(patchResponse)() : jsonResponse(200, settingsOk)),
    });
    harness.render();
    let value = await harness.settle();
    assert.equal(value.selectedCurrency, "PHP", label);
    let thrown = null;
    try { await value.updateSelectedCurrency("USD"); } catch (error) { thrown = error.message; }
    value = harness.render();
    if (outcome === "USD") {
      assert.equal(thrown, null, label);
      assert.equal(value.selectedCurrency, "USD", label);
    } else {
      assert.equal(thrown, outcome, label);
      assert.equal(value.selectedCurrency, "PHP", label);
    }
    assert.deepEqual({ ...harness.requests.find((request) => request.method === "PATCH").body }, { selectedCurrency: "USD" }, label);
  }

  // 조회 hook에 확인 없는 response.json()이 남지 않는다(알림 무시 쓰기의 .json().catch는 그대로).
  for (const file of ["components/transactions/use-monthly-transactions.ts", "components/electric/use-electric-readings.ts", "components/calendar/use-bank-notifications.ts", "components/settings/app-settings-provider.tsx"]) {
    assert.doesNotMatch(fs.readFileSync(path.join(rootDir, file), "utf8"), /\.json\(\)(?!\.catch)/, file);
  }
});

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
