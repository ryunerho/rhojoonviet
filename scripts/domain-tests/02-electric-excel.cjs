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
  toArrayBuffer,
  electricRow,
  invokeElectricSave,
} = require("./harness.cjs");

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
