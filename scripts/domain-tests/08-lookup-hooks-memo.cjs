/* eslint-disable @typescript-eslint/no-require-imports */

const {
  assert,
  fs,
  path,
  vm,
  rootDir,
  test,
  requireProject,
  flushLogout,
  createFakeStorage,
  compileApiRequestIn,
  createLoginNextModule,
  toArrayBuffer,
  createMonthlyQueryHarness,
  analyticsQueryOptions,
  NETWORK_FAILURE,
  jsonResponse,
  htmlResponse,
  loadSaveGatewayModule,
  runTranspiledInContext,
} = require("./harness.cjs");

// 거래 조회 route(달력·분석·메모 검색)를 가짜 transactions 테이블로 실행한다(Task 98~100).
function lookupRow(index, overrides = {}) {
  const id = `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
  return {
    id,
    user_id: null,
    // 여러 행이 같은 created_at을 갖게 해 id가 마지막 정렬 키로 순서를 고정하는지 본다.
    created_at: `2026-10-01T00:00:0${index % 3}.000Z`,
    spent_date: `2026-10-${String((index % 31) + 1).padStart(2, "0")}`,
    category: "식비",
    amount_vnd: "22000",
    amount_krw: "1210",
    input_currency: "VND",
    input_amount: "22000",
    input_to_krw: "0.055",
    vnd_to_krw: "0.055",
    exchange_rate_status: "정상",
    memo: `거래 ${index}`,
    ...overrides,
  };
}

function likePatternToRegExp(pattern) {
  let source = "";
  for (let index = 0; index < pattern.length; index += 1) {
    const character = pattern[index];
    if (character === "\\") source += pattern[++index].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    else if (character === "%") source += "[\\s\\S]*";
    else if (character === "_") source += "[\\s\\S]";
    else source += character.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${source}$`, "i");
}

function createTransactionTableClient(rows, { cap = 1000, override = (result) => result } = {}) {
  const queries = [];
  const client = {
    from(table) {
      const recorded = { table, filters: [], orders: [], range: null, limit: null, options: {} };
      const filter = (op) => (column, ...args) => { recorded.filters.push([op, column, ...args]); return query; };
      const query = {
        select(columns, options) { recorded.columns = columns; recorded.options = options ?? {}; return query; },
        is: filter("is"), not: filter("not"), gte: filter("gte"), lt: filter("lt"), lte: filter("lte"), ilike: filter("ilike"),
        order(column, options) { recorded.orders.push({ column, ascending: options.ascending }); return query; },
        range(from, to) { recorded.range = [from, to]; return query; },
        limit(count) { recorded.limit = count; return query; },
        then(resolve, reject) {
          return Promise.resolve().then(() => {
            queries.push(recorded);
            const matching = rows.filter((row) => recorded.filters.every(([op, column, a, b]) => {
              const value = row[column];
              if (op === "is") return value === a;
              if (op === "not") { assert.deepEqual([a, b], ["is", null]); return value !== null; }
              if (op === "gte") return value >= a;
              if (op === "lt") return value < a;
              if (op === "lte") return value <= a;
              if (op === "ilike") return value !== null && likePatternToRegExp(a).test(value);
              throw new Error(`unexpected filter ${op}`);
            }));
            matching.sort((left, right) => {
              for (const { column, ascending } of recorded.orders) {
                if (left[column] !== right[column]) return (left[column] < right[column] ? -1 : 1) * (ascending ? 1 : -1);
              }
              return 0;
            });
            const start = recorded.range ? recorded.range[0] : 0;
            const end = recorded.range ? recorded.range[1] + 1 : (recorded.limit ?? matching.length);
            const data = matching.slice(start, Math.min(end, start + cap));
            const columns = recorded.columns.split(", ");
            const projected = data.map((row) => Object.fromEntries(columns.map((column) => [column, row[column]])));
            return override({ data: projected, count: recorded.options.count === "exact" ? matching.length : null, error: null }, queries.length - 1);
          }).then(resolve, reject);
        },
      };
      return query;
    },
  };
  return { client, queries };
}

async function invokeLookupRoute(routeFile, url, rows, options) {
  const supabaseModule = requireProject("lib/supabase/server.ts");
  const originalGetClient = supabaseModule.getSupabaseAdminClient;
  const originalConsoleError = console.error;
  const fake = createTransactionTableClient(rows, options);
  const loggedErrors = [];
  try {
    supabaseModule.getSupabaseAdminClient = () => fake.client;
    console.error = (...args) => loggedErrors.push(args);
    const { GET } = requireProject(routeFile);
    const response = await GET(new Request(`http://localhost${url}`));
    return { status: response.status, payload: await response.json(), queries: fake.queries, loggedErrors };
  } finally {
    supabaseModule.getSupabaseAdminClient = originalGetClient;
    console.error = originalConsoleError;
  }
}

const calendarMonth = (rows, options) => invokeLookupRoute("app/api/transactions/calendar/route.ts", "/api/transactions/calendar?month=2026-10", rows, options);
const compareAscending = (columns) => (left, right) => {
  for (const column of columns) if (left[column] !== right[column]) return left[column] < right[column] ? -1 : 1;
  return 0;
};

test("Task 98: a calendar month with more than 1000 rows returns every row in a stable order", async () => {
  const october = Array.from({ length: 2345 }, (_, index) => lookupRow(index));
  const outside = [lookupRow(9001, { spent_date: "2026-09-30" }), lookupRow(9002, { spent_date: "2026-11-01" }), lookupRow(9003, { user_id: "someone" })];
  // 행 순서를 섞어 DB가 정렬하는 것처럼 동작하게 한다.
  const table = [...october].reverse().concat(outside);
  const result = await calendarMonth(table);
  assert.equal(result.status, 200);
  assert.equal(result.payload.supabaseConfigured, true);
  assert.equal(result.payload.transactions.length, 2345);
  const expected = [...october].sort(compareAscending(["spent_date", "created_at", "id"]));
  assert.deepEqual(result.payload.transactions.map((item) => item.id), expected.map((row) => row.id));
  assert.equal(new Set(result.payload.transactions.map((item) => item.id)).size, 2345);

  assert.equal(result.queries.length, 3);
  for (const [index, query] of result.queries.entries()) {
    assert.equal(query.table, "transactions");
    assert.equal(query.options.count, "exact");
    assert.deepEqual(query.filters, [["is", "user_id", null], ["gte", "spent_date", "2026-10-01"], ["lt", "spent_date", "2026-11-01"]]);
    assert.deepEqual(query.orders, ["spent_date", "created_at", "id"].map((column) => ({ column, ascending: true })));
    assert.deepEqual(query.range, [index * 1000, index * 1000 + 999]);
  }

  // 1000행 이하 달은 한 번만 읽는다. 빈 달도 count 0을 확인하고 끝난다.
  const small = await calendarMonth(october.slice(0, 1000));
  assert.equal(small.status, 200);
  assert.equal(small.payload.transactions.length, 1000);
  assert.equal(small.queries.length, 1);
  const empty = await calendarMonth([]);
  assert.equal(empty.status, 200);
  assert.deepEqual(empty.payload.transactions, []);
  assert.equal(empty.queries.length, 1);
});

test("Task 98: the calendar returns an error instead of partial data when paging cannot be verified", async () => {
  const rows = Array.from({ length: 2345 }, (_, index) => lookupRow(index));
  const cases = [
    ["count changes between pages", (result, index) => (index === 1 ? { ...result, count: result.count + 1 } : result)],
    ["count shrinks between pages", (result, index) => (index === 1 ? { ...result, count: result.count - 1 } : result)],
    ["a page comes back empty", (result, index) => (index === 1 ? { ...result, data: [] } : result)],
    ["a page repeats rows", (() => {
      let firstPage = null;
      return (result, index) => {
        if (index === 0) firstPage = result.data;
        return index === 1 ? { ...result, data: firstPage } : result;
      };
    })()],
    ["a row has no id", (result, index) => (index === 2 ? { ...result, data: result.data.map((row, rowIndex) => (rowIndex === 0 ? { ...row, id: "" } : row)) } : result)],
    ["a page has more rows than the count", (result, index) => (index === 2 ? { ...result, data: [...result.data, lookupRow(99_999)] } : result)],
    ["the count is missing", (result) => ({ ...result, count: null })],
    ["data is not an array", (result, index) => (index === 1 ? { ...result, data: null } : result)],
    ["a page fails", (result, index) => (index === 1 ? { data: null, count: null, error: { message: "timeout" } } : result)],
  ];
  for (const [label, override] of cases) {
    const result = await calendarMonth(rows, { override });
    assert.equal(result.status, 500, label);
    assert.deepEqual(result.payload, { error: "달력 데이터를 불러오지 못했습니다." }, label);
    assert.equal(result.loggedErrors.length, 1, label);
  }

  // 서버가 1000행보다 적게 잘라 줘도(cap) 빠짐없이 이어서 읽는다.
  const capped = await calendarMonth(rows, { cap: 700 });
  assert.equal(capped.status, 200);
  assert.equal(capped.payload.transactions.length, 2345);
  assert.deepEqual(capped.queries.map((query) => query.range[0]), [0, 700, 1400, 2100]);
});

test("Task 99: calendar, analytics and search share one lookup module with an identical mapper", async () => {
  const { TRANSACTION_LOOKUP_SELECT, toCalendarTransaction } = requireProject("lib/transactions/transaction-lookup.ts");
  const { TRANSACTION_RECORD_SELECT } = requireProject("lib/transactions/transaction-record.ts");
  assert.equal(TRANSACTION_LOOKUP_SELECT, "id, spent_date, category, amount_vnd, amount_krw, input_currency, input_amount, input_to_krw, vnd_to_krw, memo");
  const recordColumns = TRANSACTION_RECORD_SELECT.split(", ");
  assert.ok(TRANSACTION_LOOKUP_SELECT.split(", ").every((column) => recordColumns.includes(column)), "lookup columns are a subset of the record columns");

  // 변환 결과는 예전 route별 mapTransactionRow와 같다(키 순서·문자열 변환·null 유지).
  const mapped = toCalendarTransaction({ id: "a", spent_date: "2026-10-03", category: "식비", amount_vnd: 22000, amount_krw: 1210, input_currency: "USD", input_amount: 0.85, input_to_krw: null, vnd_to_krw: 0.055, memo: null });
  assert.equal(JSON.stringify(mapped), JSON.stringify({ id: "a", spentDate: "2026-10-03", category: "식비", amountVnd: "22000", amountKrw: "1210", inputCurrency: "USD", inputAmount: "0.85", inputToKrw: null, vndToKrw: "0.055", memo: null }));
  assert.equal(toCalendarTransaction({ ...lookupRow(1), input_to_krw: "1400.5" }).inputToKrw, "1400.5");

  // 분석도 같은 검증된 페이지 읽기를 쓴다(종료일 포함 lte).
  const rows = Array.from({ length: 1500 }, (_, index) => lookupRow(index));
  const analytics = await invokeLookupRoute("app/api/transactions/analytics/route.ts", "/api/transactions/analytics?from=2026-10-01&to=2026-10-31", rows.concat(lookupRow(5000, { spent_date: "2026-11-01" })));
  assert.equal(analytics.status, 200);
  assert.equal(analytics.payload.transactions.length, 1500);
  assert.equal(analytics.queries.length, 2);
  assert.deepEqual(analytics.queries[0].filters, [["is", "user_id", null], ["gte", "spent_date", "2026-10-01"], ["lte", "spent_date", "2026-10-31"]]);
  const brokenAnalytics = await invokeLookupRoute("app/api/transactions/analytics/route.ts", "/api/transactions/analytics?from=2026-10-01&to=2026-10-31", rows, { override: (result, index) => (index === 1 ? { ...result, count: 1499 } : result) });
  assert.equal(brokenAnalytics.status, 500);
  assert.deepEqual(brokenAnalytics.payload, { error: "분석 데이터를 불러오지 못했습니다." });

  // 복사본이 남지 않았다: 조회 열·행 타입·변환 함수는 lookup module에만 있다.
  const lookupColumns = '"id, spent_date, category, amount_vnd, amount_krw, input_currency, input_amount, input_to_krw, vnd_to_krw, memo"';
  const offenders = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(path.join(rootDir, dir), { withFileTypes: true })) {
      const relative = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(relative);
      else if (/\.(ts|tsx)$/.test(entry.name) && relative !== path.join("lib", "transactions", "transaction-lookup.ts")) {
        const source = fs.readFileSync(path.join(rootDir, relative), "utf8");
        if (source.includes(lookupColumns) || /function mapTransactionRow|function toCalendarTransaction/.test(source)) offenders.push(relative);
      }
    }
  };
  for (const dir of ["app", "lib", "components"]) walk(dir);
  assert.deepEqual(offenders, []);
  for (const file of ["calendar", "analytics", "search"]) {
    const source = fs.readFileSync(path.join(rootDir, `app/api/transactions/${file}/route.ts`), "utf8");
    assert.match(source, /from "@\/lib\/transactions\/transaction-lookup"/, file);
    assert.match(source, /\.map\(toCalendarTransaction\)/, file);
    assert.doesNotMatch(source, /type TransactionRow =|PAGE_SIZE/, file);
  }
});

const searchMemoRows = (rows, memo, options) => invokeLookupRoute("app/api/transactions/search/route.ts", `/api/transactions/search?${new URLSearchParams({ memo })}`, rows, options);
const compareNewestFirst = (left, right) => {
  for (const column of ["spent_date", "created_at", "id"]) if (left[column] !== right[column]) return left[column] < right[column] ? 1 : -1;
  return 0;
};

test("Task 100: a * memo search reads further pages until it has 50 true matches, newest first", async () => {
  // 7행에 1행만 진짜 `Grab*Food`. 나머지는 DB 와일드카드에만 걸리는 GrabXFood.
  const rows = Array.from({ length: 1400 }, (_, index) => lookupRow(index, { memo: index % 7 === 0 ? `Grab*Food ${index}` : `GrabXFood ${index}` }));
  rows.push(lookupRow(8000, { memo: null }), lookupRow(8001, { memo: "Grab*Food other user", user_id: "someone" }));
  const result = await searchMemoRows(rows, "grab*food");
  assert.equal(result.status, 200);
  const expected = rows.filter((row) => row.user_id === null && row.memo && row.memo.startsWith("Grab*Food")).sort(compareNewestFirst).slice(0, 50);
  assert.equal(result.payload.transactions.length, 50);
  assert.deepEqual(result.payload.transactions.map((item) => item.id), expected.map((row) => row.id));
  assert.ok(result.payload.transactions.every((item) => item.memo.includes("Grab*Food")));
  assert.ok(result.queries.length > 1, "the first page alone does not hold 50 true matches");
  for (const [index, query] of result.queries.entries()) {
    assert.deepEqual(query.filters.find(([op]) => op === "ilike"), ["ilike", "memo", "%grab_food%"]);
    assert.deepEqual(query.orders, ["spent_date", "created_at", "id"].map((column) => ({ column, ascending: false })));
    assert.deepEqual(query.range, [index * 200, index * 200 + 199]);
    assert.equal(query.limit, null);
  }

  // 행이 끝나면 찾은 만큼 돌려준다.
  const few = await searchMemoRows(rows.slice(0, 300), "grab*food");
  assert.equal(few.payload.transactions.length, rows.slice(0, 300).filter((row) => row.memo.startsWith("Grab*Food")).length);
  assert.equal(few.queries.length, 2);

  // 진짜 결과가 없는 검색어도 최대 10페이지(2000행)까지만 읽는다.
  const noise = Array.from({ length: 5000 }, (_, index) => lookupRow(index, { memo: `GrabXFood ${index}` }));
  const bounded = await searchMemoRows(noise, "grab*food");
  assert.equal(bounded.status, 200);
  assert.deepEqual(bounded.payload.transactions, []);
  assert.equal(bounded.queries.length, 10);

  const failed = await searchMemoRows(rows, "grab*food", { override: (result, index) => (index === 1 ? { data: null, error: { message: "down" } } : result) });
  assert.equal(failed.status, 500);
  assert.deepEqual(failed.payload, { error: "검색 중 오류가 발생했습니다." });
});

test("Task 100: a memo search without * stays one query limited to 50", async () => {
  const rows = Array.from({ length: 120 }, (_, index) => lookupRow(index, { memo: `할인 50% ${index}` }));
  const result = await searchMemoRows(rows, "50%");
  assert.equal(result.status, 200);
  assert.equal(result.queries.length, 1);
  const [query] = result.queries;
  assert.equal(query.limit, 50);
  assert.equal(query.range, null);
  assert.equal(query.options.count, undefined);
  assert.equal(query.columns, requireProject("lib/transactions/transaction-lookup.ts").TRANSACTION_LOOKUP_SELECT);
  assert.deepEqual(query.filters, [["is", "user_id", null], ["not", "memo", "is", null], ["ilike", "memo", "%50\\%%"]]);
  assert.deepEqual(query.orders, ["spent_date", "created_at", "id"].map((column) => ({ column, ascending: false })));
  assert.deepEqual(result.payload.transactions.map((item) => item.id), [...rows].sort(compareNewestFirst).slice(0, 50).map((row) => row.id));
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
  runTranspiledInContext(file, context, { jsx: true });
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

test("Task 97: memo field shows a clear button only when text exists and clears on tap", () => {
  const file = "components/ui/memo-field.tsx";
  const jsx = (type, props) => ({ type, props });
  const context = vm.createContext({ exports: {} });
  context.require = (request) => {
    if (request === "react") {
      return {
        useCallback: (fn) => fn,
        useEffect: () => {},
        useId: () => "id",
        useMemo: (fn) => fn(),
        useRef: (initial) => ({ current: initial }),
        useState: (initial) => [typeof initial === "function" ? initial() : initial, () => {}],
      };
    }
    if (request === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "Fragment" };
    if (request === "lucide-react") return { X: "X" };
    return requireProject(request.slice(2));
  };
  runTranspiledInContext(file, context, { jsx: true });
  const find = (node, type) => {
    if (!node || typeof node !== "object") return null;
    if (Array.isArray(node)) return node.map((child) => find(child, type)).find(Boolean) ?? null;
    if (node.type === type) return node;
    return find(node.props?.children, type);
  };
  const render = (props) => context.exports.MemoField({ onChange: () => {}, submitBlocked: false, ...props });

  // 메모가 비어 있으면 버튼이 없다.
  assert.equal(find(render({ value: "" }), "button"), null);

  // 메모가 있으면 버튼이 보이고, 누르면 빈 값으로 바꾸고 메모칸에 포커스를 둔다.
  const changes = [];
  let focused = 0;
  const button = find(render({ value: "점심", onChange: (value) => changes.push(value) }), "button");
  assert.equal(button.props.type, "button", "form을 제출하지 않는다");
  assert.equal(button.props["aria-label"], "메모 지우기");
  assert.equal(button.props.disabled, false);
  assert.match(button.props.className, /\bh-11\b.*\bw-11\b/, "터치 크기 44px");
  button.props.onClick({ currentTarget: { parentElement: { querySelector: () => ({ focus: () => { focused += 1; } }) } } });
  assert.deepEqual(changes, [""]);
  assert.equal(focused, 1);

  // 저장·삭제 중에는 누를 수 없다.
  assert.equal(find(render({ value: "점심", submitBlocked: true }), "button").props.disabled, true);

  // 글자가 버튼 밑으로 들어가지 않게 오른쪽 여백을 둔다. 라벨은 메모칸과 연결된다.
  const tree = render({ value: "점심" });
  const textarea = find(tree, "textarea");
  assert.match(textarea.props.className, /\bpr-11\b/);
  assert.equal(find(tree, "label").props.htmlFor, textarea.props.id);
});

// ---- Task 104: Task 103 검토에서 찾은 버그 7건 ----

test("Task 104: Excel accepts amounts below 1 (0.5 USD) and still rejects zero", async () => {
  const { createTransactionsWorkbookBuffer, parseTransactionsWorkbook } = requireProject("lib/db-excel/transactions.ts");
  // USD 1 = 1400 KRW, VND 1 = 0.056 KRW. 금액마다 KRW·VND를 맞춰 일관성 검사를 통과시킨다.
  const parseAmount = async (inputAmount, amountKrw = "700", amountVnd = "12500") => {
    const workbook = await createTransactionsWorkbookBuffer([{
      spent_date: "2026-05-03", category: "식비", amount_vnd: amountVnd, amount_krw: amountKrw,
      input_currency: "USD", input_amount: inputAmount, input_to_krw: "1400", vnd_to_krw: "0.056",
      exchange_rate_status: "정상", memo: "합성",
    }]);
    return parseTransactionsWorkbook(toArrayBuffer(workbook), { scope: "all", currency: "USD", from: null, to: null });
  };

  for (const [amount, expected, krw, vnd] of [["0.5", "0.5", "700", "12500"], ["0.05", "0.05", "70", "1250"], ["0.50", "0.5", "700", "12500"], ["10.5", "10.5", "14700", "262500"]]) {
    const parsed = await parseAmount(amount, krw, vnd);
    assert.deepEqual(parsed.errors, [], amount);
    assert.equal(parsed.validRows[0].input_amount, expected, amount);
  }
  for (const amount of ["0", "0.00", "0.0"]) {
    const parsed = await parseAmount(amount);
    assert.equal(parsed.validRows.length, 0, amount);
    assert.ok(parsed.errors.some((error) => error.column === "input_amount"), amount);
  }
});

test("Task 104: pull-to-refresh asks for confirmation only when there is real input", () => {
  const read = (file) => fs.readFileSync(path.join(rootDir, file), "utf8");
  // 통화 선택: 편집 중일 때만. (설정이 늦게 도착해 draft와 저장 통화가 달라도 입력이 아니다)
  assert.match(read("components/settings/currency-selection-section.tsx"), /data-pull-refresh-draft=\{editingCurrency\}/);
  // 설정 탭 기간: 현재 날짜가 아니라 화면을 연 시점의 기본 기간과 비교한다(자정을 넘겨도 그대로).
  const view = read("components/database/database-view.tsx");
  assert.match(view, /scope !== "all" \|\| rangeChanged\)\}/);
  assert.doesNotMatch(view, /!== getTodayDateValue\(\)|!== firstDayOfMonth\(\)|!== `\$\{getCurrentMonthValue\(\)\}-01`/);
  const hook = read("components/database/use-transactions-excel.ts");
  assert.match(hook, /const \[initialRange\] = useState\(\(\) => \(\{ from, to \}\)\);/);
  assert.match(hook, /const rangeChanged = from !== initialRange\.from \|\| to !== initialRange\.to;/);
});

test("Task 104: dismissing a notification and logging in never show browser English errors", async () => {
  const englishError = /Unexpected token|Failed to fetch|Load failed|JSON/;
  const fakeFetch = (response) => (response === NETWORK_FAILURE ? () => { throw new TypeError("Failed to fetch"); } : () => response);

  // 알림 무시: 1번째 요청은 목록 조회, 2번째가 PATCH.
  const dismissWith = async (response) => {
    const harness = createQueryHookRunner("components/calendar/use-bank-notifications.ts", "useBankNotifications", {
      fetchResponse: (_url, _init, count) => (count === 1 ? jsonResponse(200, { notifications: [] }) : fakeFetch(response)()),
    });
    harness.render();
    const hook = await harness.settle();
    const outcome = await hook.dismiss("n-1").then((value) => ({ value }), (error) => ({ message: error.message }));
    return { outcome, request: harness.requests.at(-1) };
  };
  let result = await dismissWith(jsonResponse(200, { ok: true }));
  assert.deepEqual(result.outcome, { value: "dismissed" });
  assert.deepEqual(result.request, { url: "/api/bank-notifications/n-1", method: "PATCH", body: { status: "dismissed" } });
  result = await dismissWith(htmlResponse(200));
  assert.deepEqual(result.outcome, { value: "dismissed" }, "2xx without a readable body is still dismissed");
  const { BANK_NOTIFICATION_NOT_PENDING } = requireProject("lib/bank-notification/pending.ts");
  result = await dismissWith(jsonResponse(409, { code: BANK_NOTIFICATION_NOT_PENDING }));
  assert.deepEqual(result.outcome, { value: "unavailable" });
  for (const [label, response, expected] of [
    ["no response", NETWORK_FAILURE, "알림을 처리하지 못했습니다. 연결을 확인해 주세요."],
    ["html 500", htmlResponse(500), "알림을 처리하지 못했습니다."],
    ["server message", jsonResponse(500, { error: "서버 문구" }), "서버 문구"],
  ]) {
    result = await dismissWith(response);
    assert.deepEqual(result.outcome, { message: expected }, label);
    assert.doesNotMatch(result.outcome.message, englishError, label);
  }

  // 로그인: state 순서는 password, error, loading.
  const loginWith = async (response) => {
    const hooks = [];
    let index = 0;
    const assigned = [];
    const client = createLoginNextModule("app/login/login-form.tsx", {
      react: { useState: (initial) => { const slot = index++; if (!(slot in hooks)) hooks[slot] = initial; return [hooks[slot], (next) => { hooks[slot] = next; }]; } },
      "lucide-react": { LockKeyhole: "svg" }, "@/components/ui/action-button": { ActionButton: "button" }, "@/components/ui/status-message": { StatusMessage: "div" },
    }, { window: { location: { assign: (target) => assigned.push(target) } }, fetch: async () => fakeFetch(response)() });
    index = 0;
    await client.LoginForm({ configError: false, nextPath: "/" }).props.children.props.children.props.onSubmit({ preventDefault() {} });
    return { error: hooks[1], loading: hooks[2], assigned };
  };
  for (const [label, response, expected] of [
    ["no response", NETWORK_FAILURE, "로그인하지 못했습니다. 연결을 확인해 주세요."],
    ["html 500", htmlResponse(500), "로그인에 실패했습니다."],
    ["2xx html", htmlResponse(200), "로그인에 실패했습니다."],
    ["server message", jsonResponse(401, { error: "비밀번호가 올바르지 않습니다." }), "비밀번호가 올바르지 않습니다."],
  ]) {
    const login = await loginWith(response);
    assert.equal(login.error, expected, label);
    assert.doesNotMatch(login.error, englishError, label);
    assert.equal(login.loading, false, label);
    assert.deepEqual(login.assigned, [], `${label}: never navigates`);
  }
  assert.deepEqual((await loginWith(jsonResponse(200, { ok: true }))).assigned, ["/"]);
});

test("Task 104: memo rule saves go through requestApi and a 2xx without a body is not a failure", () => {
  const section = fs.readFileSync(path.join(rootDir, "components/database/bank-memo-rules-section.tsx"), "utf8");
  assert.doesNotMatch(section, /await fetch\(|response\.json\(\)/, "no direct fetch or unguarded body read");
  assert.match(section, /requestApi\("\/api\/bank-memo-rules", jsonRequest\("POST", \{ keyword, memo, category \}\)\)/);
  assert.match(section, /jsonRequest\("PATCH", \{ keyword: edit\.keyword, memo: edit\.memo, category: edit\.category \}\)/);
  assert.match(section, /requestApi\(`\/api\/bank-memo-rules\/\$\{rule\.id\}`, \{ method: "DELETE" \}\)/);
  // 본문을 못 읽은 2xx: 저장된 것으로 보고 목록을 다시 읽는다.
  assert.match(section, /const savedRule = readSavedRule\(payload\);\s*if \(savedRule\) \{[\s\S]*?return true;\s*\}\s*const reloaded = await reloadRules\(\);\s*if \(reloaded\) setRules\(reloaded\);\s*return reloaded !== null;/);
  assert.equal(section.match(/const listUpdated = await applySavedRule\(/g)?.length, 2, "adding and editing both use applySavedRule");
  assert.match(section, /function showSaveResult\(listUpdated: boolean\) \{\s*if \(listUpdated\) \{\s*setShowSavedPopup\(true\);\s*\} else \{\s*setStatus\(\{ tone: "error", message: SAVED_BUT_LIST_STALE_MESSAGE \}\);/);
});

test("Task 104: the electric tab's default month follows Vietnam time, not the server's UTC clock", () => {
  const { getCurrentMonthValue } = requireProject("lib/electric/calculations.ts");
  // 베트남 11월 1일 00:00 = UTC 10월 31일 17:00.
  assert.equal(getCurrentMonthValue(new Date("2026-10-31T16:59:59Z")), "2026-10");
  assert.equal(getCurrentMonthValue(new Date("2026-10-31T17:00:00Z")), "2026-11");
  assert.equal(getCurrentMonthValue(new Date("2026-11-01T06:59:00Z")), "2026-11");
  assert.equal(getCurrentMonthValue(new Date("2026-12-31T17:00:00Z")), "2027-01");
  assert.match(getCurrentMonthValue(), /^\d{4}-\d{2}$/);
});

test("Task 104: the spending form clears the amount in the same render and PWA storage access cannot throw", () => {
  const form = fs.readFileSync(path.join(rootDir, "components/forms/use-spending-form.ts"), "utf8");
  assert.doesNotMatch(form, /priorCurrencyRef/);
  assert.match(form, /if \(priorCurrency !== selectedCurrency\) \{\s*setPriorCurrency\(selectedCurrency\);\s*setAmountInput\(""\);/);
  assert.doesNotMatch(form, /useEffect\(\(\) => \{[^}]*setAmountInput\(""\)/, "no delayed reset in an effect");

  const provider = fs.readFileSync(path.join(rootDir, "components/pwa/pwa-provider.tsx"), "utf8");
  const helpers = provider.slice(provider.indexOf("function readLocalFlag"), provider.indexOf("export function PwaProvider"));
  assert.equal(provider.match(/localStorage\./g)?.length, 3, "localStorage is touched only inside the three guarded helpers");
  assert.equal(helpers.match(/localStorage\./g)?.length, 3);
  assert.equal(helpers.match(/\} catch \{/g)?.length, 3);
});

// ---- Task 113: 소비 입력·수정 메모 자동완성 ----

test("Task 113: memo autocomplete aggregates distinct memos and filters with Hangul jamo support", () => {
  const {
    aggregateMemoSuggestions,
    filterMemoSuggestions,
    findMemoHighlightRange,
    recordMemoSuggestion,
  } = requireProject("lib/transactions/memo-autocomplete.ts");

  const aggregated = aggregateMemoSuggestions([
    { memo: "  편의점 ", spent_date: "2026-11-01" },
    { memo: "편의점", spent_date: "2026-11-10" },
    { memo: "편의점", spent_date: "2026-11-15" },
    { memo: "편의점-세븐일레븐", spent_date: "2026-11-12" },
    { memo: "편의점-세븐일레븐", spent_date: "2026-11-14" },
    { memo: "편의점-페밀리마트", spent_date: "2026-11-16" },
    { memo: "우편물", spent_date: "2026-11-20" },
    { memo: "grab", spent_date: "2026-11-05" },
    { memo: "Grab", spent_date: "2026-11-18" },
    { memo: "", spent_date: "2026-11-19" },
    { memo: "   ", spent_date: "2026-11-19" },
    { memo: null, spent_date: "2026-11-19" },
  ]);

  assert.deepEqual(
    aggregated,
    [
      { memo: "편의점", count: 3, lastUsedDate: "2026-11-15" },
      { memo: "Grab", count: 2, lastUsedDate: "2026-11-18" },
      { memo: "편의점-세븐일레븐", count: 2, lastUsedDate: "2026-11-14" },
      { memo: "우편물", count: 1, lastUsedDate: "2026-11-20" },
      { memo: "편의점-페밀리마트", count: 1, lastUsedDate: "2026-11-16" },
    ],
    "trims whitespace, ignores blanks, merges case-insensitively with latest spelling, and sorts by count then date",
  );

  // 빈 입력은 추천하지 않는다.
  assert.deepEqual(filterMemoSuggestions(aggregated, ""), []);
  assert.deepEqual(filterMemoSuggestions(aggregated, "   "), []);

  // '편' 입력: 앞부분 일치(빈도·최근순)가 중간 포함('우편물')보다 먼저 나온다.
  assert.deepEqual(
    filterMemoSuggestions(aggregated, "편").map((item) => item.memo),
    ["편의점", "편의점-세븐일레븐", "편의점-페밀리마트", "우편물"],
  );

  // 한글 조합 중('ㅍ' → '편ㅇ' → '편으' → '편의' → '편의점-ㅅ')에도 목록이 깜빡이며 사라지지 않는다.
  assert.deepEqual(
    filterMemoSuggestions(aggregated, "ㅍ").map((item) => item.memo),
    ["편의점", "편의점-세븐일레븐", "편의점-페밀리마트"],
  );
  for (const composing of ["편ㅇ", "편으", "편의", "편의ㅈ"]) {
    assert.deepEqual(
      filterMemoSuggestions(aggregated, composing).map((item) => item.memo),
      ["편의점", "편의점-세븐일레븐", "편의점-페밀리마트"],
      `keeps suggestions while composing "${composing}"`,
    );
  }
  assert.deepEqual(
    filterMemoSuggestions(aggregated, "편의점-ㅅ").map((item) => item.memo),
    ["편의점-세븐일레븐"],
  );

  // 완전 일치('편의점')는 제외하되 하위/확장 항목은 그대로 추천한다.
  assert.deepEqual(
    filterMemoSuggestions(aggregated, "편의점").map((item) => item.memo),
    ["편의점-세븐일레븐", "편의점-페밀리마트"],
  );

  // 중간 포함 검색('세븐')과 최대 개수 제한.
  assert.deepEqual(
    filterMemoSuggestions(aggregated, "세븐").map((item) => item.memo),
    ["편의점-세븐일레븐"],
  );
  assert.equal(filterMemoSuggestions(aggregated, "편", 2).length, 2);

  // 새 메모 낙관적 추가 및 기존 메모 카운트 증가.
  const recorded = recordMemoSuggestion(aggregated, "편의점-페밀리마트", "2026-11-25");
  assert.equal(recorded.find((item) => item.memo === "편의점-페밀리마트").count, 2);
  assert.equal(recorded.find((item) => item.memo === "편의점-페밀리마트").lastUsedDate, "2026-11-25");
  const added = recordMemoSuggestion(recorded, "편의점-GS25", "2026-11-26");
  assert.equal(added.find((item) => item.memo === "편의점-GS25").count, 1);

  // 하이라이트 구간: 일반 포함은 인덱스 반환, 자모 전용 매칭은 null.
  assert.deepEqual(findMemoHighlightRange("편의점-세븐일레븐", "세븐"), { start: 4, end: 6 });
  assert.equal(findMemoHighlightRange("편의점-세븐일레븐", "편의점-ㅅ"), null);
});

test("Task 113: GET /api/transactions/memo-suggestions reads all pages, filters rows, and handles failures", async () => {
  const rows = Array.from({ length: 1250 }, (_, index) => lookupRow(index, {
    memo: index % 3 === 0 ? "편의점" : index % 3 === 1 ? "편의점-세븐일레븐" : "카페",
    spent_date: index === 1249 ? "2026-11-30" : "2026-10-15",
  }));
  rows.push(
    lookupRow(9001, { memo: null }),
    lookupRow(9002, { memo: "   " }),
    lookupRow(9003, { memo: "타사용자메모", user_id: "other-user" }),
  );

  const result = await invokeLookupRoute(
    "app/api/transactions/memo-suggestions/route.ts",
    "/api/transactions/memo-suggestions",
    rows,
  );
  assert.equal(result.status, 200);
  assert.equal(result.payload.supabaseConfigured, true);
  assert.equal(result.queries.length, 2, "reads past the 1000-row Supabase cap");
  assert.equal(result.queries[0].columns, "id, memo, spent_date, category");
  assert.deepEqual(
    result.payload.suggestions.map((item) => [item.memo, item.count, item.lastUsedDate]),
    [
      ["편의점-세븐일레븐", 417, "2026-11-30"],
      ["편의점", 417, "2026-10-15"],
      ["카페", 416, "2026-10-15"],
    ],
  );
  assert.equal(result.payload.suggestions.some((item) => item.memo === "타사용자메모"), false);

  // DB 오류 시 500.
  const failed = await invokeLookupRoute(
    "app/api/transactions/memo-suggestions/route.ts",
    "/api/transactions/memo-suggestions",
    rows,
    { override: (res, pageIndex) => (pageIndex === 1 ? { data: null, count: null, error: { message: "down" } } : res) },
  );
  assert.equal(failed.status, 500);
  assert.equal(failed.payload.error, "메모 추천 목록을 불러오지 못했습니다.");

  // Supabase 미설정 시 빈 목록 + supabaseConfigured: false.
  const supabaseModule = requireProject("lib/supabase/server.ts");
  const originalGetClient = supabaseModule.getSupabaseAdminClient;
  try {
    supabaseModule.getSupabaseAdminClient = () => null;
    const { GET } = requireProject("app/api/transactions/memo-suggestions/route.ts");
    const response = await GET();
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { suggestions: [], supabaseConfigured: false });
  } finally {
    supabaseModule.getSupabaseAdminClient = originalGetClient;
  }
});

test("Task 113: memo suggestion cache updates on new save and invalidates on memo change or logout", () => {
  const originalWindow = globalThis.window;
  const fakeStorage = createFakeStorage();
  globalThis.window = { localStorage: fakeStorage };

  try {
    const responseCache = requireProject("lib/client/response-cache.ts");
    const persistentCache = requireProject("lib/client/persistent-cache.ts");
    const transactionCache = requireProject("lib/client/transaction-cache.ts");
    const key = transactionCache.MEMO_SUGGESTIONS_QUERY_KEY;

    const initialPayload = {
      suggestions: [{ memo: "편의점", count: 2, lastUsedDate: "2026-11-10" }],
      supabaseConfigured: true,
    };
    responseCache.setCachedResponse(key, initialPayload);
    persistentCache.writePersistedEntry(key, initialPayload);

    // 새 메모 저장 시 메모리·localStorage 캐시에 즉시 반영된다.
    transactionCache.recordMemoSuggestionInCache("편의점-세븐일레븐", "2026-11-20");
    assert.deepEqual(
      responseCache.getCachedResponse(key).data.suggestions.map((item) => item.memo),
      ["편의점", "편의점-세븐일레븐"],
    );
    assert.deepEqual(
      persistentCache.readPersistedEntry(key).data.suggestions.map((item) => item.memo),
      ["편의점", "편의점-세븐일레븐"],
    );

    // 메모 수정 시 invalidateMemoSuggestionsCache가 두 캐시를 비운다.
    transactionCache.invalidateMemoSuggestionsCache();
    assert.equal(responseCache.getCachedResponse(key), undefined);
    assert.equal(persistentCache.readPersistedEntry(key), null);

    // invalidateMonthlyTransactionsCache(삭제·Excel·동기화)도 메모 추천 캐시를 함께 비운다.
    responseCache.setCachedResponse(key, initialPayload);
    persistentCache.writePersistedEntry(key, initialPayload);
    transactionCache.invalidateMonthlyTransactionsCache();
    assert.equal(responseCache.getCachedResponse(key), undefined);
    assert.equal(persistentCache.readPersistedEntry(key), null);

    // 로그아웃 경로(deletePersistedEntries(() => true))도 메모 추천 캐시를 제거한다.
    persistentCache.writePersistedEntry(key, initialPayload);
    persistentCache.deletePersistedEntries(() => true);
    assert.equal(persistentCache.readPersistedEntry(key), null);
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});

test("Task 113: MemoField shows suggestions on input, selects via click or Arrow+Enter, keeps plain Enter submit, and closes on Escape", () => {
  const file = "components/ui/memo-field.tsx";
  const jsx = (type, props) => ({ type, props });
  const states = [];
  const refs = [];
  let stateIndex = 0;
  let refIndex = 0;
  let idCount = 0;
  const context = vm.createContext({ exports: {} });
  context.require = (request) => {
    if (request === "react") {
      return {
        useCallback: (fn) => fn,
        useEffect: () => {},
        useId: () => `id-${++idCount}`,
        useMemo: (fn) => fn(),
        useRef: (initial) => {
          const idx = refIndex++;
          if (!(idx in refs)) refs[idx] = { current: initial };
          return refs[idx];
        },
        useState: (initial) => {
          const idx = stateIndex++;
          if (!(idx in states)) states[idx] = typeof initial === "function" ? initial() : initial;
          return [
            states[idx],
            (next) => { states[idx] = typeof next === "function" ? next(states[idx]) : next; },
          ];
        },
      };
    }
    if (request === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "Fragment" };
    if (request === "lucide-react") return { X: "X" };
    return requireProject(request.slice(2));
  };
  runTranspiledInContext(file, context, { jsx: true });

  const findAll = (node, predicate, out = []) => {
    if (!node || typeof node !== "object") return out;
    if (Array.isArray(node)) {
      node.forEach((child) => findAll(child, predicate, out));
      return out;
    }
    if (predicate(node)) out.push(node);
    findAll(node.props?.children, predicate, out);
    return out;
  };

  const suggestions = [
    { memo: "편의점", count: 10, lastUsedDate: "2026-11-20" },
    { memo: "편의점-세븐일레븐", count: 5, lastUsedDate: "2026-11-18" },
    { memo: "편의점-페밀리마트", count: 2, lastUsedDate: "2026-11-15" },
  ];

  let currentValue = "편";
  let submitCount = 0;
  let focusedTextarea = 0;
  const render = (overrides = {}) => {
    stateIndex = 0;
    refIndex = 0;
    idCount = 0;
    return context.exports.MemoField({
      value: currentValue,
      onChange: (next) => { currentValue = next; },
      submitBlocked: false,
      suggestions,
      ...overrides,
    });
  };

  // 포커스 전에는 추천 목록이 열리지 않는다.
  let tree = render();
  assert.equal(findAll(tree, (n) => n.props?.role === "listbox").length, 0);

  // 포커스하면 추천 목록이 열린다.
  const textarea = findAll(tree, (n) => n.type === "textarea")[0];
  tree.props.ref.current = { querySelector: () => ({ focus: () => { focusedTextarea += 1; } }) };
  textarea.props.onFocus();
  tree = render();
  assert.equal(findAll(tree, (n) => n.props?.role === "listbox").length, 1);
  const options = findAll(tree, (n) => n.props?.role === "option");
  assert.equal(options.length, 3);
  assert.ok(options.every((opt) => opt.props.tabIndex === -1), "options stay out of Tab focus trap");

  // 하이라이트 없이 Enter를 누르면 기존 D-004 그대로 폼을 제출한다.
  let prevented = 0;
  findAll(tree, (n) => n.type === "textarea")[0].props.onKeyDown({
    key: "Enter",
    shiftKey: false,
    keyCode: 13,
    nativeEvent: { isComposing: false },
    preventDefault: () => { prevented += 1; },
    stopPropagation: () => {},
    currentTarget: { form: { requestSubmit: () => { submitCount += 1; } } },
  });
  assert.equal(prevented, 1);
  assert.equal(submitCount, 1);
  assert.equal(currentValue, "편");

  // ArrowDown 후 Enter를 누르면 추천 항목을 선택하고 폼은 제출하지 않는다.
  findAll(tree, (n) => n.type === "textarea")[0].props.onKeyDown({
    key: "ArrowDown",
    shiftKey: false,
    keyCode: 40,
    nativeEvent: { isComposing: false },
    preventDefault: () => {},
    stopPropagation: () => {},
  });
  tree = render();
  findAll(tree, (n) => n.type === "textarea")[0].props.onKeyDown({
    key: "Enter",
    shiftKey: false,
    keyCode: 13,
    nativeEvent: { isComposing: false },
    preventDefault: () => {},
    stopPropagation: () => {},
    currentTarget: { form: { requestSubmit: () => { submitCount += 1; } } },
  });
  assert.equal(currentValue, "편의점");
  assert.equal(submitCount, 1, "selecting a suggestion does not auto-submit");
  assert.equal(focusedTextarea, 1, "keeps focus on textarea after selecting");
  tree = render();
  assert.equal(findAll(tree, (n) => n.props?.role === "listbox").length, 0, "closes listbox after selecting");

  // 다시 입력을 바꾸면('편의점-') 하위 추천이 열리고, 클릭으로 선택할 수 있다.
  findAll(tree, (n) => n.type === "textarea")[0].props.onChange({ target: { value: "편의점-" } });
  tree = render();
  const subOptions = findAll(tree, (n) => n.props?.role === "option");
  assert.equal(subOptions.length, 2);
  subOptions[0].props.onClick();
  assert.equal(currentValue, "편의점-세븐일레븐");
  tree = render();
  assert.equal(findAll(tree, (n) => n.props?.role === "listbox").length, 0);

  // Escape는 목록만 닫고 이벤트를 차단한다.
  findAll(tree, (n) => n.type === "textarea")[0].props.onChange({ target: { value: "편" } });
  tree = render();
  assert.equal(findAll(tree, (n) => n.props?.role === "listbox").length, 1);
  let escapePrevented = 0;
  let escapeStopped = 0;
  findAll(tree, (n) => n.type === "textarea")[0].props.onKeyDown({
    key: "Escape",
    shiftKey: false,
    keyCode: 27,
    nativeEvent: { isComposing: false },
    preventDefault: () => { escapePrevented += 1; },
    stopPropagation: () => { escapeStopped += 1; },
  });
  assert.equal(escapePrevented, 1);
  assert.equal(escapeStopped, 1);
  tree = render();
  assert.equal(findAll(tree, (n) => n.props?.role === "listbox").length, 0);
});

// ---- Task 114: 메모 자동완성 선택 시 카테고리 자동 지정 ----

test("Task 114: memo autocomplete picks most frequent category (latest on tie) and records category on new memo", () => {
  const {
    aggregateMemoSuggestions,
    recordMemoSuggestion,
  } = requireProject("lib/transactions/memo-autocomplete.ts");

  const aggregated = aggregateMemoSuggestions([
    // '살라 주차': 생활 2회(11-01, 11-10), 기타 1회(11-20, 더 최근이지만 횟수 적음) → 대표 카테고리 '생활'
    { memo: "살라 주차", spent_date: "2026-11-01", category: "생활" },
    { memo: "살라 주차", spent_date: "2026-11-10", category: "생활" },
    { memo: "살라 주차", spent_date: "2026-11-20", category: "기타" },
    // '살라 카페': 식비 1회(11-01), 유흥 1회(11-15) → 동률이므로 최근 사용일 '유흥'
    { memo: "살라 카페", spent_date: "2026-11-01", category: "식비" },
    { memo: "살라 카페", spent_date: "2026-11-15", category: "유흥" },
    // 잘못된 카테고리·null은 무시하고 유효 카테고리만 반영한다.
    { memo: "살라 마트", spent_date: "2026-11-18", category: "알수없음" },
    { memo: "살라 마트", spent_date: "2026-11-12", category: "식비" },
    { memo: "카테고리없음", spent_date: "2026-11-12", category: null },
  ]);

  assert.deepEqual(
    aggregated,
    [
      { memo: "살라 주차", count: 3, lastUsedDate: "2026-11-20", category: "생활" },
      { memo: "살라 마트", count: 2, lastUsedDate: "2026-11-18", category: "식비" },
      { memo: "살라 카페", count: 2, lastUsedDate: "2026-11-15", category: "유흥" },
      { memo: "카테고리없음", count: 1, lastUsedDate: "2026-11-12" },
    ],
  );

  // 새 메모 저장 시 카테고리가 함께 기록된다.
  const withNew = recordMemoSuggestion(aggregated, "살라 세차", "2026-11-25", "생활");
  assert.deepEqual(
    withNew.find((item) => item.memo === "살라 세차"),
    { memo: "살라 세차", count: 1, lastUsedDate: "2026-11-25", category: "생활" },
  );

  // 카테고리가 없던 기존 항목에 저장되면 카테고리가 채워진다.
  const filled = recordMemoSuggestion(withNew, "카테고리없음", "2026-11-26", "주거");
  assert.equal(filled.find((item) => item.memo === "카테고리없음").category, "주거");
});

test("Task 114: GET /api/transactions/memo-suggestions returns representative category per memo", async () => {
  const rows = [
    lookupRow(1, { memo: "살라 주차", spent_date: "2026-11-01", category: "생활" }),
    lookupRow(2, { memo: "살라 주차", spent_date: "2026-11-05", category: "생활" }),
    lookupRow(3, { memo: "살라 주차", spent_date: "2026-11-20", category: "기타" }),
    lookupRow(4, { memo: "살라 커피", spent_date: "2026-11-02", category: "식비" }),
    lookupRow(5, { memo: "살라 커피", spent_date: "2026-11-19", category: "유흥" }),
  ];

  const result = await invokeLookupRoute(
    "app/api/transactions/memo-suggestions/route.ts",
    "/api/transactions/memo-suggestions",
    rows,
  );
  assert.equal(result.status, 200);
  assert.deepEqual(result.payload.suggestions, [
    { memo: "살라 주차", count: 3, lastUsedDate: "2026-11-20", category: "생활" },
    { memo: "살라 커피", count: 2, lastUsedDate: "2026-11-19", category: "유흥" },
  ]);
});

test("Task 114: memo suggestion cache keeps same-category saves, invalidates on category mismatch or edit, and refreshes legacy cache", async () => {
  const originalWindow = globalThis.window;
  const fakeStorage = createFakeStorage();
  globalThis.window = { localStorage: fakeStorage };

  try {
    const responseCache = requireProject("lib/client/response-cache.ts");
    const persistentCache = requireProject("lib/client/persistent-cache.ts");
    const transactionCache = requireProject("lib/client/transaction-cache.ts");
    const key = transactionCache.MEMO_SUGGESTIONS_QUERY_KEY;

    const initialPayload = {
      suggestions: [{ memo: "살라 주차", count: 2, lastUsedDate: "2026-11-10", category: "생활" }],
      supabaseConfigured: true,
    };
    responseCache.setCachedResponse(key, initialPayload);
    persistentCache.writePersistedEntry(key, initialPayload);

    // 같은 카테고리로 저장하면 캐시가 즉시 갱신된다.
    transactionCache.recordMemoSuggestionInCache("살라 주차", "2026-11-12", "생활");
    assert.deepEqual(responseCache.getCachedResponse(key).data.suggestions, [
      { memo: "살라 주차", count: 3, lastUsedDate: "2026-11-12", category: "생활" },
    ]);

    // 새 메모 저장 시 카테고리와 함께 즉시 추가된다.
    transactionCache.recordMemoSuggestionInCache("살라 세탁", "2026-11-15", "생활");
    assert.deepEqual(
      responseCache.getCachedResponse(key).data.suggestions.find((item) => item.memo === "살라 세탁"),
      { memo: "살라 세탁", count: 1, lastUsedDate: "2026-11-15", category: "생활" },
    );

    // 기존 대표 카테고리와 다른 카테고리로 저장하면 최빈도·동률 순위가 바뀔 수 있어 캐시를 비운다.
    transactionCache.recordMemoSuggestionInCache("살라 주차", "2026-11-20", "기타");
    assert.equal(responseCache.getCachedResponse(key), undefined);
    assert.equal(persistentCache.readPersistedEntry(key), null);

    // 저장 게이트웨이: 새 저장 시 카테고리 전달, 메모가 있는 거래의 카테고리 수정 시 추천 캐시 무효화.
    const gatewayCache = { applied: [], invalidated: 0, memoInvalidated: 0, recordedMemos: [] };
    const gateway = loadSaveGatewayModule({
      fetch: async () => jsonResponse(200, { transaction: { id: "tx-1" } }),
      cache: gatewayCache,
    });
    await gateway.saveNewTransaction({
      spentDate: "2026-11-20",
      category: "생활",
      amountVnd: "100000",
      amountKrw: "5500",
      inputCurrency: "VND",
      inputAmount: "100000",
      inputToKrw: "0.055",
      vndToKrw: "0.055",
      exchangeRateStatus: "정상",
      memo: "살라 주차",
    });
    assert.deepEqual(gatewayCache.recordedMemos, [
      { memo: "살라 주차", spentDate: "2026-11-20", category: "생활" },
    ]);

    const baseTx = {
      id: "tx-1",
      spentDate: "2026-11-20",
      category: "식비",
      amountVnd: "100000",
      amountKrw: "5500",
      inputCurrency: "VND",
      inputAmount: "100000",
      inputToKrw: "0.055",
      vndToKrw: "0.055",
      memo: "살라 주차",
    };
    const baseEdit = {
      spentDate: "2026-11-20",
      category: "생활",
      amountVnd: "100000",
      amountKrw: "5500",
      inputCurrency: "VND",
      inputAmount: "100000",
      memo: "살라 주차",
    };
    await gateway.saveTransactionEdit(baseTx, baseEdit);
    assert.equal(gatewayCache.memoInvalidated, 1, "invalidates memo suggestions when category changes on a memo transaction");

    // 메모가 비어 있는 거래의 카테고리 변경은 추천 캐시를 불필요하게 비우지 않는다.
    await gateway.saveTransactionEdit({ ...baseTx, memo: null }, { ...baseEdit, memo: null });
    assert.equal(gatewayCache.memoInvalidated, 1);

    // 구버전(카테고리 없는) fresh 캐시가 남아 있어도 useMemoSuggestions가 서버에서 재조회한다.
    let fetchedCount = 0;
    const effects = [];
    const hookStates = [];
    let hookIndex = 0;
    const legacyPayload = {
      suggestions: [{ memo: "살라 주차", count: 2, lastUsedDate: "2026-11-10" }],
      supabaseConfigured: true,
    };
    responseCache.setCachedResponse(key, legacyPayload);

    const hookContext = vm.createContext({ exports: {} });
    hookContext.require = (request) => {
      if (request === "react") {
        return {
          useState: (initial) => {
            const idx = hookIndex++;
            if (!(idx in hookStates)) hookStates[idx] = typeof initial === "function" ? initial() : initial;
            return [hookStates[idx], (next) => { hookStates[idx] = typeof next === "function" ? next(hookStates[idx]) : next; }];
          },
          useEffect: (fn) => { effects.push(fn); },
        };
      }
      if (request === "@/lib/client/api-request") {
        return {
          requestApi: async () => {
            fetchedCount += 1;
            return {
              kind: "response",
              ok: true,
              status: 200,
              payload: {
                suggestions: [{ memo: "살라 주차", count: 2, lastUsedDate: "2026-11-10", category: "생활" }],
                supabaseConfigured: true,
              },
            };
          },
        };
      }
      if (request === "@/lib/client/response-cache") return responseCache;
      if (request === "@/lib/client/persistent-cache") return persistentCache;
      if (request === "@/lib/client/transaction-cache") return transactionCache;
      return requireProject(request.slice(2));
    };
    runTranspiledInContext("components/transactions/use-memo-suggestions.ts", hookContext);
    hookContext.exports.useMemoSuggestions();
    effects.forEach((fn) => fn());
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(fetchedCount, 1, "refetches when cached suggestions lack category metadata");
    assert.equal(hookStates[0][0].category, "생활");
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});

test("Task 114: MemoField passes selected suggestion with category without showing category text, and spending sheets wire it", () => {
  const file = "components/ui/memo-field.tsx";
  const jsx = (type, props) => ({ type, props });
  const states = [];
  const refs = [];
  let stateIndex = 0;
  let refIndex = 0;
  let idCount = 0;
  const context = vm.createContext({ exports: {} });
  context.require = (request) => {
    if (request === "react") {
      return {
        useCallback: (fn) => fn,
        useEffect: () => {},
        useId: () => `id-${++idCount}`,
        useMemo: (fn) => fn(),
        useRef: (initial) => {
          const idx = refIndex++;
          if (!(idx in refs)) refs[idx] = { current: initial };
          return refs[idx];
        },
        useState: (initial) => {
          const idx = stateIndex++;
          if (!(idx in states)) states[idx] = typeof initial === "function" ? initial() : initial;
          return [
            states[idx],
            (next) => { states[idx] = typeof next === "function" ? next(states[idx]) : next; },
          ];
        },
      };
    }
    if (request === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "Fragment" };
    if (request === "lucide-react") return { X: "X" };
    return requireProject(request.slice(2));
  };
  runTranspiledInContext(file, context, { jsx: true });

  const findAll = (node, predicate, out = []) => {
    if (!node || typeof node !== "object") return out;
    if (Array.isArray(node)) {
      node.forEach((child) => findAll(child, predicate, out));
      return out;
    }
    if (predicate(node)) out.push(node);
    findAll(node.props?.children, predicate, out);
    return out;
  };
  const collectText = (node) => {
    if (typeof node === "string" || typeof node === "number") return String(node);
    if (Array.isArray(node)) return node.map(collectText).join("");
    if (node && typeof node === "object") return collectText(node.props?.children);
    return "";
  };

  const suggestions = [
    { memo: "살라 주차", count: 5, lastUsedDate: "2026-11-20", category: "생활" },
    { memo: "살라 커피", count: 2, lastUsedDate: "2026-11-18", category: "식비" },
  ];

  let currentValue = "살라";
  let selectedCategory = "식비";
  const render = () => {
    stateIndex = 0;
    refIndex = 0;
    idCount = 0;
    return context.exports.MemoField({
      value: currentValue,
      onChange: (next) => { currentValue = next; },
      onSelectSuggestion: (suggestion) => {
        if (suggestion.category) {
          selectedCategory = suggestion.category;
        }
      },
      submitBlocked: false,
      suggestions,
    });
  };

  let tree = render();
  const textarea = findAll(tree, (n) => n.type === "textarea")[0];
  tree.props.ref.current = { querySelector: () => ({ focus: () => {} }) };
  textarea.props.onFocus();
  tree = render();

  const options = findAll(tree, (n) => n.props?.role === "option");
  assert.equal(options.length, 2);
  // 추천 목록에는 메모만 표시하고 카테고리 이름은 표시하지 않는다.
  assert.equal(collectText(options[0]), "살라 주차");
  assert.equal(collectText(options[1]), "살라 커피");

  // 클릭으로 선택하면 메모와 카테고리가 함께 바뀐다.
  options[0].props.onClick();
  assert.equal(currentValue, "살라 주차");
  assert.equal(selectedCategory, "생활");

  // ArrowDown + Enter 선택에서도 동일하게 카테고리가 바뀐다.
  currentValue = "살라";
  tree = render();
  findAll(tree, (n) => n.type === "textarea")[0].props.onChange({ target: { value: "살라" } });
  tree = render();
  const ta = findAll(tree, (n) => n.type === "textarea")[0];
  ta.props.onKeyDown({
    key: "ArrowDown", shiftKey: false, keyCode: 40,
    nativeEvent: { isComposing: false }, preventDefault: () => {}, stopPropagation: () => {},
  });
  tree = render();
  findAll(tree, (n) => n.type === "textarea")[0].props.onKeyDown({
    key: "ArrowDown", shiftKey: false, keyCode: 40,
    nativeEvent: { isComposing: false }, preventDefault: () => {}, stopPropagation: () => {},
  });
  tree = render();
  findAll(tree, (n) => n.type === "textarea")[0].props.onKeyDown({
    key: "Enter", shiftKey: false, keyCode: 13,
    nativeEvent: { isComposing: false }, preventDefault: () => {}, stopPropagation: () => {},
    currentTarget: { form: { requestSubmit: () => {} } },
  });
  assert.equal(currentValue, "살라 커피");
  assert.equal(selectedCategory, "식비");

  // 소비 입력·수정 시트 모두 onSelectSuggestion으로 대표 카테고리를 반영한다.
  const quickAddSource = fs.readFileSync(path.join(rootDir, "components/calendar/calendar-quick-add-sheet.tsx"), "utf8");
  assert.match(quickAddSource, /onSelectSuggestion=\{\(suggestion\) => \{\s*if \(suggestion\.category\) \{\s*handleCategoryChange\(suggestion\.category\);/);
  const editSheetSource = fs.readFileSync(path.join(rootDir, "components/transactions/transaction-edit-sheet.tsx"), "utf8");
  assert.match(editSheetSource, /onSelectSuggestion=\{\(suggestion\) => \{\s*const nextCategory = suggestion\.category;\s*if \(nextCategory\) \{\s*setForm\(\(prev\) => \(\{ \.\.\.prev, category: nextCategory \}\)\);/);
});
