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
require.extensions[".tsx"] = require.extensions[".ts"];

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
  runTranspiledInContext("lib/client/api-request.ts", context);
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
    if (request === "@/lib/transactions/memo-autocomplete") return requireProject("lib/transactions/memo-autocomplete.ts");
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

const monthlyTransaction = { id: "synthetic-u02", spentDate: "2026-10-01", category: "식비", amountVnd: "12345", amountKrw: "679", inputCurrency: "VND", vndToKrw: "0.055", memo: "U02 합성 항목" };

function renderAnalyticsForQuery(query, editingTransaction = null) {
  const context = vm.createContext({ exports: {}, require: (request) => {
    if (request === "react") return { useState: (initial) => [typeof initial === "function" ? initial() : initial, () => {}], useMemo: (fn) => fn(), useEffect: () => {} };
    if (request === "react/jsx-runtime") return require(request);
    if (request.includes("transaction-save-complete-popup")) return { TransactionSaveCompletePopup: "Popup", saveCompletePopupProps: (action, descriptions) => ({ action, description: descriptions[action] }) };
    if (request.includes("use-monthly-transactions")) return { useMonthlyTransactions: () => query };
    if (request.includes("app-settings-provider")) return { useAppSettings: () => ({ selectedCurrency: "VND", selectedCurrencyVersion: 0, ratesToKrw: { VND: "0.0056", KRW: "1" } }) };
    if (request.includes("use-transaction-edit")) return { useTransactionEdit: () => ({ editingTransaction, openEdit: () => {} }) };
    if (request.includes("transaction-edit-sheet")) return { TransactionEditSheet: "EditSheet" };
    if (request.includes("currency-toggle")) return { CurrencyToggle: "CurrencyToggle" };
    if (request.includes("month-nav")) return { MonthNav: "MonthNav" };
    if (request.includes("status-message")) return { StatusMessage: "StatusMessage" };
    if (request === "@/lib/calendar/date") return { ...requireProject("lib/calendar/date.ts"), getCurrentMonthValue: () => "2026-10" };
    return requireProject(request.slice(2));
  } });
  runTranspiledInContext("components/analytics/analytics-view.tsx", context, { jsx: true });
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

function createLoginNextModule(file, imports, globals = {}) {
  const context = vm.createContext({ exports: {}, URL, ...globals, require: (name) => {
    if (name === "@/lib/auth/login-next") return requireProject("lib/auth/login-next.ts");
    if (name === "@/lib/auth/request-origin") return requireProject("lib/auth/request-origin.ts");
    if (name === "@/lib/client/api-request") return compileApiRequestIn(context);
    if (name === "react/jsx-runtime") return require(name);
    if (name in imports) return imports[name];
    throw new Error(`Unexpected login next import: ${name}`);
  } });
  const compiled = ts.transpileModule(fs.readFileSync(path.join(rootDir, file), "utf8"), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }, fileName: file });
  vm.runInContext(compiled.outputText, context);
  return context.exports;
}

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
          return {
            applyTransactionToCache: (row) => cache.applied.push(row),
            invalidateMonthlyTransactionsCache: () => { cache.invalidated += 1; },
            invalidateMemoSuggestionsCache: () => { cache.memoInvalidated = (cache.memoInvalidated ?? 0) + 1; },
            recordMemoSuggestionInCache: (memo, spentDate, category) => { (cache.recordedMemos ??= []).push({ memo, spentDate, category }); },
          };
        }
        if (request === "@/lib/client/api-request") return load("lib/client/api-request.ts");
        return requireProject(request.slice(2));
      },
    });
    runTranspiledInContext(modulePath, context);
    loaded.set(modulePath, context.exports);
    return context.exports;
  };
  return load(file);
}

function loadSaveGatewayModule(fakes) {
  return loadClientWriteModule("lib/client/transaction-save-gateway.ts", fakes);
}

const NETWORK_FAILURE = Symbol("network failure");

const respondWith = (response) => () => { if (response === NETWORK_FAILURE) throw new TypeError("Load failed"); return response; };

const jsonResponse = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

const htmlResponse = (status) => ({ ok: status >= 200 && status < 300, status, json: async () => { throw new SyntaxError("Unexpected token '<'"); } });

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

function patchTransaction(body) {
  const { PATCH } = requireProject("app/api/transactions/[id]/route.ts");
  return PATCH(new Request(`http://localhost/api/transactions/${CLIENT_TX_ID}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }), { params: Promise.resolve({ id: CLIENT_TX_ID }) });
}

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
        return {
          applyTransactionToCache: (row) => cache.applied.push(row),
          invalidateMonthlyTransactionsCache: () => { cache.invalidated += 1; },
          invalidateMemoSuggestionsCache: () => { cache.memoInvalidated = (cache.memoInvalidated ?? 0) + 1; },
          recordMemoSuggestionInCache: (memo, spentDate, category) => { (cache.recordedMemos ??= []).push({ memo, spentDate, category }); },
        };
      }
      return requireProject(request.slice(2));
    },
  });
  runTranspiledInContext("components/calendar/use-bank-notification-quick-register.ts", context);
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

/** Transpile a project .ts/.tsx file and run it inside an existing vm context; the module lands in context.exports. */
function runTranspiledInContext(relPath, context, { jsx = false } = {}) {
  const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 };
  if (jsx) compilerOptions.jsx = ts.JsxEmit.ReactJSX;
  vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(rootDir, relPath), "utf8"), { compilerOptions, fileName: relPath }).outputText, context);
}

module.exports = {
  runTranspiledInContext,
  assert,
  fs,
  Module,
  path,
  ts,
  vm,
  rootDir,
  originalLoad,
  originalResolveFilename,
  tests,
  test,
  requireProject,
  resolveProjectModule,
  toArrayBuffer,
  transaction,
  electricRow,
  invokeElectricSave,
  invokeElectricUpdate,
  createLogoutHarness,
  flushLogout,
  createFakeStorage,
  compileApiRequestIn,
  createMonthlyQueryHarness,
  analyticsQueryOptions,
  monthlyTransaction,
  renderAnalyticsForQuery,
  createLoginNextModule,
  invokeWithSupabase,
  BANK_ID,
  CLIENT_TX_ID,
  bankDraft,
  postTransaction,
  loadClientWriteModule,
  loadSaveGatewayModule,
  NETWORK_FAILURE,
  respondWith,
  jsonResponse,
  htmlResponse,
  withExchangeRates,
  patchTransaction,
  createQuickRegisterHarness,
  quickNotification,
  createRecordingSupabase,
};
