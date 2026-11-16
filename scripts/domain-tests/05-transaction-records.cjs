/* eslint-disable @typescript-eslint/no-require-imports */

const {
  assert,
  fs,
  path,
  ts,
  vm,
  rootDir,
  test,
  requireProject,
  invokeElectricSave,
  invokeWithSupabase,
  BANK_ID,
  CLIENT_TX_ID,
  loadClientWriteModule,
  NETWORK_FAILURE,
  jsonResponse,
  htmlResponse,
} = require("./harness.cjs");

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
  const { sumTransactions, sumColorBasisAmounts, buildDailyColorAverageBasis, buildDailyTotals, groupTransactionsByDate } = requireProject("lib/calendar/transactions.ts");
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
  // 달력 칸 합계는 날짜별로 한 번에 계산한다: 날짜 안의 순서 유지, 색 기준 합계는 주거·기타 제외.
  const grouped = groupTransactionsByDate(rows);
  assert.deepEqual(Object.fromEntries(Object.entries(grouped).map(([date, list]) => [date, list.map(({ id }) => id)])), { "2026-11-01": ["a", "b"], "2026-11-02": ["c", "d"] });
  assert.deepEqual(JSON.parse(JSON.stringify(buildDailyTotals(grouped, "USD"))), {
    "2026-11-01": { count: 2, total: "10.35", colorBasisTotal: "10.35" },
    "2026-11-02": { count: 2, total: "500.2", colorBasisTotal: "0.2" },
  });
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
  const view = ["components/electric/electric-view.tsx", "components/electric/electric-rate-form.tsx", "components/electric/electric-reading-form.tsx", "components/electric/electric-month-summary.tsx", "components/electric/electric-reading-history.tsx", "components/electric/electric-meter-format.ts"].map((file) => fs.readFileSync(path.join(rootDir, file), "utf8")).join("\n");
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

  // 월 응답: 기록과 설정을 동시에 읽고(요청 시작 순서는 기록 → 설정), 응답은 기존 buildElectricReadingsResponse 그대로.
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
  // 삭제는 지운 행의 일자를 함께 받아 조회 없이 1회로 끝낸다.
  assert.deepEqual(fake.calls, [["delete"], ["readings", "reading_date"], ["readings", store.ELECTRIC_READING_SELECT], ["month"], ["settings", store.ELECTRICITY_RATE_SETTINGS_SELECT]]);

  // 지울 행이 없으면 404이고 월 조회를 하지 않는다.
  fake = createElectricStoreClient({ rows, currentRow: null });
  try {
    supabaseModule.getSupabaseAdminClient = () => fake.client;
    const { DELETE } = requireProject("app/api/electric-readings/[id]/route.ts");
    response = await DELETE(new Request(`http://localhost/api/electric-readings/${CLIENT_TX_ID}`, { method: "DELETE" }), { params: Promise.resolve({ id: CLIENT_TX_ID }) });
  } finally {
    supabaseModule.getSupabaseAdminClient = originalGetClient;
  }
  assert.equal(response.status, 404);
  assert.deepEqual(fake.calls, [["delete"], ["readings", "reading_date"]]);

  // 이미 읽은 단가 설정을 넘기면 설정을 다시 읽지 않는다(저장 API).
  fake = createElectricStoreClient({ rows, settingsRow });
  response = await store.respondWithElectricMonth(fake.client, "2026-11", store.toElectricityRateSettings(settingsRow));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).summary.electricityRateCurrency, "USD");
  assert.ok(!fake.calls.some(([kind]) => kind === "settings"), "known settings are not read again");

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
