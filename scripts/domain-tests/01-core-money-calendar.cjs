/* eslint-disable @typescript-eslint/no-require-imports */

const {
  assert,
  fs,
  path,
  vm,
  rootDir,
  test,
  requireProject,
  toArrayBuffer,
  transaction,
  electricRow,
  invokeElectricUpdate,
} = require("./harness.cjs");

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
  const { getTransactionAmount } = requireProject("lib/analytics/summary.ts");
  const { sumDisplayCurrencyAmounts } = requireProject("lib/transactions/display-amount.ts");
  const transactions = [
    transaction({ id: "vnd-rounds-down", spentDate: "2026-05-08", amountVnd: "101", amountKrw: "1", inputCurrency: "VND", inputAmount: "101" }),
    transaction({ id: "vnd-rounds-up", spentDate: "2026-05-09", amountVnd: "205", amountKrw: "1", inputCurrency: "VND", inputAmount: "205" }),
  ];
  const ratesToKrw = { VND: "0.006" };
  const analyticsTotal = sumDisplayCurrencyAmounts(transactions.map((item) => getTransactionAmount(item, "VND", ratesToKrw)));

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
