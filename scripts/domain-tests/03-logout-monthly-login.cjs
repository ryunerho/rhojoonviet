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
  createLogoutHarness,
  flushLogout,
  createFakeStorage,
  createMonthlyQueryHarness,
  analyticsQueryOptions,
  monthlyTransaction,
  renderAnalyticsForQuery,
  createLoginNextModule,
} = require("./harness.cjs");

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
const monthlyPayload = (transactions = [], supabaseConfigured = true) => ({ transactions, supabaseConfigured });
const monthlyResponse = (data, status = 200) => ({ ok: status === 200, status, json: async () => data });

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
