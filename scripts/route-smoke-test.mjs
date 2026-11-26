#!/usr/bin/env node

import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const host = "127.0.0.1";
const port = Number(process.env.ROUTE_SMOKE_TEST_PORT ?? 3210);
const baseUrl = `http://${host}:${port}`;
const serverLogs = [];
const testPassword = "route-smoke-password";
let serverExit = null;
let sessionCookie = "";
// 형식만 맞는 가짜 ID. 테스트 서버에는 DB 연결이 없으므로 실제 행에 닿지 않는다.
const SMOKE_UUID = "2e5c5470-a194-4a70-98cf-9a38d253c2c3";
const bankNotificationToken = "route-smoke-bank-notification-token-0123456789";

const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", host, "-p", String(port)],
  {
    cwd: process.cwd(),
    env: {
      ...process.env,
      APP_ACCESS_MAX_AGE_DAYS: "1",
      APP_ACCESS_PASSWORD: testPassword,
      APP_SESSION_SECRET: "route-smoke-session-secret-with-sufficient-length",
      BANK_NOTIFICATION_TOKEN: bankNotificationToken,
      NEXT_TELEMETRY_DISABLED: "1",
      PORT: String(port),
    },
    stdio: ["ignore", "pipe", "pipe"],
  },
);

server.stdout.on("data", (chunk) => appendLog(chunk));
server.stderr.on("data", (chunk) => appendLog(chunk));
server.on("exit", (code, signal) => {
  serverExit = { code, signal };
});

const routeCases = [
  {
    name: "POST /api/transactions validates transaction draft",
    method: "POST",
    path: "/api/transactions",
    json: {},
    status: 400,
    error: "소비일자를 확인해 주세요.",
  },
  {
    name: "POST /api/transactions/offline-sync validates queued draft",
    method: "POST",
    path: "/api/transactions/offline-sync",
    json: {},
    status: 400,
    error: "대기 항목 식별자를 확인해 주세요.",
  },
  {
    name: "POST /api/transactions rejects malformed JSON",
    method: "POST",
    path: "/api/transactions",
    raw: "{broken",
    status: 400,
    error: "요청 형식을 확인해 주세요.",
  },
  {
    name: "POST /api/transactions rejects a non-object body",
    method: "POST",
    path: "/api/transactions",
    json: null,
    status: 400,
    error: "요청 형식을 확인해 주세요.",
  },
  {
    name: "POST /api/transactions limits memo length",
    method: "POST",
    path: "/api/transactions",
    json: {
      spentDate: "2026-07-11",
      category: "식비",
      amountVnd: "100000",
      amountKrw: "560",
      inputCurrency: "VND",
      inputAmount: "100000",
      inputToKrw: "0.0056",
      vndToKrw: "0.0056",
      exchangeRateStatus: "정상",
      memo: "가".repeat(201),
    },
    status: 400,
    error: "메모는 200자까지 입력할 수 있습니다.",
  },
  {
    name: "POST /api/transactions/offline-sync rejects a non-object body",
    method: "POST",
    path: "/api/transactions/offline-sync",
    json: [],
    status: 400,
    error: "요청 형식을 확인해 주세요.",
  },
  {
    name: "PATCH /api/transactions/:id validates id",
    method: "PATCH",
    path: "/api/transactions/route-smoke-id",
    json: {},
    status: 400,
    error: "소비 내역 식별자를 확인해 주세요.",
  },
  {
    name: "DELETE /api/transactions/:id validates id",
    method: "DELETE",
    path: "/api/transactions/route-smoke-id",
    status: 400,
    error: "소비 내역 식별자를 확인해 주세요.",
  },
  {
    name: "PATCH /api/transactions/:id rejects malformed JSON",
    method: "PATCH",
    path: `/api/transactions/${SMOKE_UUID}`,
    raw: "{broken",
    status: 400,
    error: "요청 형식을 확인해 주세요.",
  },
  {
    name: "PATCH /api/transactions/:id validates update body",
    method: "PATCH",
    path: `/api/transactions/${SMOKE_UUID}`,
    json: {},
    status: 400,
    error: "소비일자를 입력해 주세요.",
  },
  {
    name: "GET /api/transactions/calendar validates month",
    path: "/api/transactions/calendar?month=bad",
    status: 400,
    error: "조회할 월을 YYYY-MM 형식으로 입력해 주세요.",
  },
  {
    name: "GET /api/transactions/analytics validates date range",
    path: "/api/transactions/analytics?from=2026-01-10&to=2026-01-01",
    status: 400,
    error: "시작일은 종료일보다 늦을 수 없습니다.",
  },
  {
    name: "GET /api/transactions/analytics limits range to 31 days",
    path: "/api/transactions/analytics?from=2026-01-01&to=2026-02-01",
    status: 400,
    error: "조회 기간은 최대 31일입니다.",
  },
  {
    name: "GET /api/transactions/search validates memo",
    path: "/api/transactions/search",
    status: 400,
    error: "검색어를 입력해 주세요.",
  },
  {
    name: "GET /api/transactions/export validates scope",
    path: "/api/transactions/export?scope=bad",
    status: 400,
    error: "다운로드 범위를 선택해 주세요.",
  },
  {
    name: "POST /api/transactions/import/preview validates form scope",
    method: "POST",
    path: "/api/transactions/import/preview",
    form: true,
    status: 400,
    error: "업로드 범위를 선택해 주세요.",
  },
  {
    name: "POST /api/transactions/import/commit validates form scope",
    method: "POST",
    path: "/api/transactions/import/commit",
    form: true,
    status: 400,
    error: "업로드 범위를 선택해 주세요.",
  },
  {
    name: "POST /api/electric-readings validates reading body",
    method: "POST",
    path: "/api/electric-readings",
    json: {},
    status: 400,
    error: "일자를 확인해 주세요.",
  },
  {
    name: "POST /api/electric-readings rejects malformed JSON",
    method: "POST",
    path: "/api/electric-readings",
    raw: "{broken",
    status: 400,
    error: "요청 형식을 확인해 주세요.",
  },
  {
    name: "POST /api/electric-readings rejects non-string meter value",
    method: "POST",
    path: "/api/electric-readings",
    json: { readingDate: "2026-07-11", meterValue: 1200, vndToKrw: "0.0056" },
    status: 400,
    error: "계량기 수치는 0 이상의 숫자이며 소수점 둘째 자리까지만 입력할 수 있습니다.",
  },
  {
    name: "PATCH /api/electric-readings/:id validates id",
    method: "PATCH",
    path: "/api/electric-readings/route-smoke-id",
    json: {},
    status: 400,
    error: "전기 기록 식별자를 확인해 주세요.",
  },
  {
    name: "DELETE /api/electric-readings/:id validates id",
    method: "DELETE",
    path: "/api/electric-readings/route-smoke-id",
    status: 400,
    error: "전기 기록 식별자를 확인해 주세요.",
  },
  {
    name: "PATCH /api/electric-readings/:id rejects malformed JSON",
    method: "PATCH",
    path: `/api/electric-readings/${SMOKE_UUID}`,
    raw: "{broken",
    status: 400,
    error: "요청 형식을 확인해 주세요.",
  },
  {
    name: "PATCH /api/electric-readings/:id validates meter body",
    method: "PATCH",
    path: `/api/electric-readings/${SMOKE_UUID}`,
    json: {},
    status: 400,
    error: "계량기 수치는 0 이상의 숫자이며 소수점 둘째 자리까지만 입력할 수 있습니다.",
  },
  {
    name: "GET /api/bank-notifications lists an empty queue without a database",
    method: "GET",
    path: "/api/bank-notifications",
    status: 200,
    error: undefined,
  },
  {
    name: "PATCH /api/bank-notifications/:id validates id",
    method: "PATCH",
    path: "/api/bank-notifications/route-smoke-id",
    json: { status: "dismissed" },
    status: 400,
    error: "알림 식별자를 확인해 주세요.",
  },
  {
    name: "PATCH /api/bank-notifications/:id accepts only dismissal",
    method: "PATCH",
    path: `/api/bank-notifications/${SMOKE_UUID}`,
    json: { status: "registered" },
    status: 400,
    error: "알림 상태를 확인해 주세요.",
  },
  {
    name: "PATCH /api/bank-notifications/:id rejects malformed JSON",
    method: "PATCH",
    path: `/api/bank-notifications/${SMOKE_UUID}`,
    raw: "{broken",
    status: 400,
    error: "요청 형식을 확인해 주세요.",
  },
  {
    name: "PATCH /api/bank-notifications/:id reaches storage for a valid dismissal",
    method: "PATCH",
    path: `/api/bank-notifications/${SMOKE_UUID}`,
    json: { status: "dismissed" },
    status: 503,
    error: "Supabase 환경변수가 설정되지 않았습니다.",
  },
  {
    name: "GET /api/bank-memo-rules lists no rules without a database",
    method: "GET",
    path: "/api/bank-memo-rules",
    status: 200,
    error: undefined,
  },
  {
    name: "POST /api/bank-memo-rules rejects malformed JSON",
    method: "POST",
    path: "/api/bank-memo-rules",
    raw: "{broken",
    status: 400,
    error: "요청 형식을 확인해 주세요.",
  },
  {
    name: "POST /api/bank-memo-rules requires a keyword",
    method: "POST",
    path: "/api/bank-memo-rules",
    json: { keyword: " ", memo: "쇼피" },
    status: 400,
    error: "포함 문구를 입력해 주세요.",
  },
  {
    name: "POST /api/bank-memo-rules rejects an unknown category",
    method: "POST",
    path: "/api/bank-memo-rules",
    json: { keyword: "shopee", memo: "쇼피", category: "교통" },
    status: 400,
    error: "카테고리를 확인해 주세요.",
  },
  {
    name: "POST /api/bank-memo-rules reaches storage for a valid rule",
    method: "POST",
    path: "/api/bank-memo-rules",
    json: { keyword: "shopee", memo: "쇼피", category: "생활" },
    status: 503,
    error: "Supabase 환경변수가 설정되지 않았습니다.",
  },
  {
    name: "PATCH /api/bank-memo-rules/:id validates id",
    method: "PATCH",
    path: "/api/bank-memo-rules/route-smoke-id",
    json: { keyword: "shopee", memo: "쇼피", category: "생활" },
    status: 400,
    error: "규칙 식별자를 확인해 주세요.",
  },
  {
    name: "PATCH /api/bank-memo-rules/:id rejects malformed JSON",
    method: "PATCH",
    path: `/api/bank-memo-rules/${SMOKE_UUID}`,
    raw: "{broken",
    status: 400,
    error: "요청 형식을 확인해 주세요.",
  },
  {
    name: "PATCH /api/bank-memo-rules/:id rejects an unknown category",
    method: "PATCH",
    path: `/api/bank-memo-rules/${SMOKE_UUID}`,
    json: { keyword: "shopee", memo: "쇼피", category: "교통" },
    status: 400,
    error: "카테고리를 확인해 주세요.",
  },
  {
    name: "PATCH /api/bank-memo-rules/:id reaches storage for a valid edit",
    method: "PATCH",
    path: `/api/bank-memo-rules/${SMOKE_UUID}`,
    json: { keyword: "shopee", memo: "쇼피", category: "생활" },
    status: 503,
    error: "Supabase 환경변수가 설정되지 않았습니다.",
  },
  {
    name: "DELETE /api/bank-memo-rules/:id validates id",
    method: "DELETE",
    path: "/api/bank-memo-rules/route-smoke-id",
    status: 400,
    error: "규칙 식별자를 확인해 주세요.",
  },
  {
    name: "POST /api/transactions validates the bank notification link",
    method: "POST",
    path: "/api/transactions",
    json: { spentDate: "2026-11-03", bankNotificationId: "not-a-uuid" },
    status: 400,
    error: "알림 식별자를 확인해 주세요.",
  },
  {
    name: "PATCH /api/settings rejects a non-object body",
    method: "PATCH",
    path: "/api/settings",
    json: null,
    status: 400,
    error: "통화 설정 형식을 확인해 주세요.",
  },
  {
    name: "GET /api/account-balance needs storage",
    method: "GET",
    path: "/api/account-balance",
    status: 503,
    error: "Supabase 환경변수가 설정되지 않았습니다.",
  },
  {
    name: "PUT /api/account-balance rejects malformed JSON",
    method: "PUT",
    path: "/api/account-balance",
    raw: "{broken",
    status: 400,
    error: "잔고 형식을 확인해 주세요.",
  },
  {
    name: "PUT /api/account-balance rejects a negative balance",
    method: "PUT",
    path: "/api/account-balance",
    json: { amountVnd: "-1000" },
    status: 400,
    error: "잔고는 0 이상의 정수(VND)로 입력해 주세요.",
  },
  {
    name: "PUT /api/account-balance reaches storage for a valid balance",
    method: "PUT",
    path: "/api/account-balance",
    json: { amountVnd: "3,500,000" },
    status: 503,
    error: "Supabase 환경변수가 설정되지 않았습니다.",
  },
  {
    name: "POST /api/account-balance rejects a zero deposit",
    method: "POST",
    path: "/api/account-balance",
    json: { amountVnd: "0" },
    status: 400,
    error: "입금액은 1 이상의 정수(VND)로 입력해 주세요.",
  },
  {
    name: "POST /api/account-balance rejects a zero withdrawal",
    method: "POST",
    path: "/api/account-balance",
    json: { amountVnd: "0", direction: "withdraw" },
    status: 400,
    error: "뺄 금액은 1 이상의 정수(VND)로 입력해 주세요.",
  },
  {
    name: "POST /api/account-balance rejects an unknown direction",
    method: "POST",
    path: "/api/account-balance",
    json: { amountVnd: "1000", direction: "transfer" },
    status: 400,
    error: "입금 형식을 확인해 주세요.",
  },
  {
    name: "POST /api/account-balance reaches storage for a valid withdrawal",
    method: "POST",
    path: "/api/account-balance",
    json: { amountVnd: "50,000", direction: "withdraw" },
    status: 503,
    error: "Supabase 환경변수가 설정되지 않았습니다.",
  },
  {
    name: "POST /api/account-balance rejects a non-object body",
    method: "POST",
    path: "/api/account-balance",
    json: [],
    status: 400,
    error: "입금 형식을 확인해 주세요.",
  },
];

try {
  await waitForServer();
  await assertAuthenticationBoundary();
  sessionCookie = await login();
  await assertOriginBoundary();
  await assertBankNotificationIntake();
  await assertBankNotificationQueueRequiresSession();

  for (const routeCase of routeCases) {
    await assertRouteCase(routeCase);
  }

  console.log(`route smoke tests passed: ${routeCases.length}`);
} finally {
  await stopServer();
}

function appendLog(chunk) {
  serverLogs.push(chunk.toString());

  if (serverLogs.length > 60) {
    serverLogs.shift();
  }
}

async function waitForServer() {
  const deadline = Date.now() + 30000;

  while (Date.now() < deadline) {
    if (serverExit) {
      throw new Error(formatFailure("Next server exited before route tests started."));
    }

    try {
      const response = await fetch(`${baseUrl}/login`, {
        redirect: "manual",
      });

      if (response.status === 200) {
        return;
      }
    } catch {
      // The server can take a moment to bind its local port.
    }

    await delay(300);
  }

  throw new Error(formatFailure(`Next server did not become ready at ${baseUrl}.`));
}

async function assertRouteCase(routeCase) {
  const init = {
    method: routeCase.method ?? "GET",
    redirect: "manual",
    headers: {
      Cookie: sessionCookie,
    },
  };

  if ("json" in routeCase) {
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(routeCase.json);
  }

  if ("raw" in routeCase) {
    init.headers["Content-Type"] = "application/json";
    init.body = routeCase.raw;
  }

  if (routeCase.form) {
    init.body = new FormData();
  }

  const response = await fetch(`${baseUrl}${routeCase.path}`, init);
  const text = await response.text();
  let payload = null;

  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(`${routeCase.name}: expected JSON response, received ${JSON.stringify(text)}`);
  }

  if (response.status !== routeCase.status) {
    throw new Error(
      `${routeCase.name}: expected status ${routeCase.status}, received ${response.status} with ${text}`,
    );
  }

  if (payload?.error !== routeCase.error) {
    throw new Error(
      `${routeCase.name}: expected error ${JSON.stringify(routeCase.error)}, received ${JSON.stringify(payload?.error)}`,
    );
  }

  console.log(`ok - ${routeCase.name}`);
}

async function assertAuthenticationBoundary() {
  const balanceResponse = await fetch(`${baseUrl}/api/account-balance`, { redirect: "manual" });
  if (balanceResponse.status !== 401) {
    throw new Error(`unauthenticated account balance request was not rejected: ${balanceResponse.status}`);
  }

  const response = await fetch(`${baseUrl}/api/transactions/calendar?month=2026-08`, {
    redirect: "manual",
  });
  const payload = await response.json();

  if (response.status !== 401 || payload?.error !== "로그인이 필요합니다.") {
    throw new Error(`unauthenticated API request was not rejected: ${response.status}`);
  }

  console.log("ok - protected API returns JSON 401 without a session");
}

async function login() {
  const failedResponse = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Forwarded-For": "127.0.0.1",
    },
    body: JSON.stringify({ password: "wrong-password" }),
  });

  if (failedResponse.status !== 401) {
    throw new Error(`invalid password was not rejected: ${failedResponse.status}`);
  }

  console.log("ok - invalid app password is rejected");

  const response = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Forwarded-For": "127.0.0.1",
    },
    body: JSON.stringify({ password: testPassword }),
  });
  const setCookie = response.headers.get("set-cookie");

  if (response.status !== 200 || !setCookie) {
    throw new Error(`valid app password did not create a session: ${response.status}`);
  }

  console.log("ok - valid app password creates a session");
  return setCookie.split(";", 1)[0];
}

async function stopServer() {
  if (serverExit) {
    return;
  }

  server.kill("SIGTERM");
  await delay(1000);

  if (!serverExit) {
    server.kill("SIGKILL");
  }
}

async function assertOriginBoundary() {
  let checks = 0;
  async function check(name, path, method, headers, status, error, body = "{}") {
    const response = await fetch(path.startsWith("http://") ? path : `${baseUrl}${path}`, {
      method, redirect: "manual", headers,
      ...(method === "GET" || method === "HEAD" ? {} : { body }),
    });
    assertStatus(response, status, name);
    if (error) {
      const payload = await response.json();
      if (payload.error !== error) throw new Error(`${name}: unexpected error ${payload.error}`);
    }
    if (status === 403 && (response.headers.get("set-cookie") || response.headers.get("clear-site-data") || response.headers.get("cache-control") !== "no-store")) {
      throw new Error(`${name}: rejection must not mutate session/cache and must be no-store`);
    }
    checks++;
    console.log(`ok - ${name}`);
    return response;
  }
  const denied = "같은 출처의 요청만 허용됩니다.";
  const authenticated = { Cookie: sessionCookie, "Content-Type": "application/json" };
  for (const path of ["/api/login", "/api/logout", "/api/transactions", "/api/transactions/offline-sync", "/api/electric-readings", "/api/transactions/import/preview", "/api/transactions/import/commit"]) {
    await check(`external Origin blocked before ${path}`, path, "POST", { ...authenticated, Origin: "https://foreign.example" }, 403, denied);
  }
  for (const method of ["PUT", "PATCH", "DELETE"]) {
    await check(`external ${method} blocked`, "/api/transactions/origin-smoke-id", method, { ...authenticated, Origin: "https://foreign.example" }, 403, denied);
  }
  for (const site of ["cross-site", "same-site"]) {
    for (const origin of [null, baseUrl]) {
      await check(`${site} ${origin ? "same Origin" : "no Origin"} blocked`, "/api/logout", "POST", { ...authenticated, "Sec-Fetch-Site": site, ...(origin ? { Origin: origin } : {}) }, 403, denied);
    }
  }
  for (const origin of ["null", "", `${baseUrl}/`, `${baseUrl}/path`, `${baseUrl}?x=1`, `${baseUrl}#hash`, `http://user@${host}:${port}`, `http://${host}:${port + 1}`, `https://${host}:${port}`, `${baseUrl}, https://foreign.example`]) {
    await check(`invalid Origin ${JSON.stringify(origin)} blocked`, "/api/logout", "POST", { ...authenticated, Origin: origin }, 403, denied);
  }
  await check("forwarded Host cannot authorize foreign Origin", "/api/logout", "POST", { ...authenticated, Origin: "http://foreign.example", "X-Forwarded-Host": "foreign.example" }, 403, denied);
  await check("forwarded protocol cannot authorize a foreign host", "/api/logout", "POST", { ...authenticated, Origin: "https://foreign.example", "X-Forwarded-Proto": "https" }, 403, denied);
  await check("Next runtime URL reflects normalized forwarded HTTPS transport", "/api/transactions", "POST", { ...authenticated, Origin: `https://${host}:${port}`, "X-Forwarded-Proto": "https" }, 400, "소비일자를 확인해 주세요.");
  for (const path of ["/api", "/api/probe.js", "/api/probe.css", "/api/transactions/probe.png"]) {
    await check(`API matcher rejects external mutation at ${path}`, path, "POST", { Origin: "https://foreign.example" }, 403, denied);
    await check(`API matcher keeps authentication at ${path}`, path, "GET", {}, 401, "로그인이 필요합니다.");
  }
  await check("Origin-less request remains authenticated", "/api/transactions", "POST", { "Content-Type": "application/json" }, 401, "로그인이 필요합니다.");
  await check("same-origin request remains authenticated", "/api/transactions", "POST", { Origin: baseUrl, "Content-Type": "application/json" }, 401, "로그인이 필요합니다.");
  await check("same-origin JSON reaches transaction validation", "/api/transactions", "POST", { ...authenticated, Origin: baseUrl, "Sec-Fetch-Site": "same-origin" }, 400, "소비일자를 확인해 주세요.");
  await check("same-origin offline sync reaches draft validation", "/api/transactions/offline-sync", "POST", { ...authenticated, Origin: baseUrl }, 400, "대기 항목 식별자를 확인해 주세요.");
  const formResponse = await fetch(`${baseUrl}/api/transactions/import/preview`, { method: "POST", headers: { Cookie: sessionCookie, Origin: baseUrl }, body: new FormData() });
  assertStatus(formResponse, 400, "same-origin Excel multipart validation");
  if ((await formResponse.json()).error !== "업로드 범위를 선택해 주세요.") throw new Error("same-origin Excel validation changed");
  checks++;
  for (const path of ["/api/transactions/import/preview", "/api/transactions/import/commit"]) {
    const notMultipart = await fetch(`${baseUrl}${path}`, { method: "POST", headers: { Cookie: sessionCookie, Origin: baseUrl, "Content-Type": "application/json" }, body: "{" });
    assertStatus(notMultipart, 400, `${path} answers a non-multipart body with 400`);
    if ((await notMultipart.json()).error !== "요청 형식을 확인해 주세요.") throw new Error("non-multipart Excel upload message changed");
    checks++;
  }
  await check("actual localhost Host matches browser Origin", `http://localhost:${port}/api/transactions`, "POST", { ...authenticated, Origin: `http://localhost:${port}` }, 400, "소비일자를 확인해 주세요.");
  await check("safe external GET retains session requirement", "/api/transactions/calendar?month=bad", "GET", { Origin: "https://foreign.example", "Sec-Fetch-Site": "cross-site" }, 401, "로그인이 필요합니다.");
  await check("safe external GET retains validation with session", "/api/transactions/calendar?month=bad", "GET", { Cookie: sessionCookie, Origin: "https://foreign.example", "Sec-Fetch-Site": "cross-site" }, 400, "조회할 월을 YYYY-MM 형식으로 입력해 주세요.");
  await check("blocked logout preserves valid session", "/api/transactions/calendar?month=bad", "GET", { Cookie: sessionCookie }, 400, "조회할 월을 YYYY-MM 형식으로 입력해 주세요.");
  const loggedIn = await check("same-origin login creates session", "/api/login", "POST", { "Content-Type": "application/json", Origin: baseUrl, "Sec-Fetch-Site": "same-origin" }, 200, null, JSON.stringify({ password: testPassword }));
  if (!loggedIn.headers.get("set-cookie")) throw new Error("same-origin login did not create a cookie");
  for (const headers of [authenticated, { ...authenticated, Origin: baseUrl, "Sec-Fetch-Site": "same-origin" }]) {
    const loggedOut = await check(`logout succeeds ${headers.Origin ? "same-origin" : "without Origin"}`, "/api/logout", "POST", headers, 200);
    if (!loggedOut.headers.get("set-cookie")?.includes("Max-Age=0") || loggedOut.headers.get("clear-site-data") !== '"cache"') throw new Error("successful logout contract changed");
  }
  console.log(`origin boundary route checks passed: ${checks}`);
}

// 단축어 접수 경로: 세션 없이 토큰으로만 통과한다. 테스트 서버에는 DB가 없으므로
// 등록 대상 알림은 저장 직전 503에서 멈춘다(= 인증·검증을 모두 통과했다는 뜻).
async function assertBankNotificationIntake() {
  const path = "/api/bank-notifications/intake";
  const receivedAt = "2026-11-03T13:20:00+07:00";
  const card = "Debit정상승인 SAMPLE USER님(**01) 03-11-2026/13:17/154,800/SAMPLE FOOD MARKET,출금가능금액 450,000(VND)";
  const bearer = { Authorization: `Bearer ${bankNotificationToken}`, "Content-Type": "application/json" };
  let checks = 0;

  async function check(name, init, status, expected) {
    const response = await fetch(`${baseUrl}${init.path ?? path}`, { method: "POST", redirect: "manual", ...init });
    const payload = await response.json();
    assertStatus(response, status, name);
    for (const [key, value] of Object.entries(expected)) {
      if (payload?.[key] !== value) throw new Error(`${name}: expected ${key}=${JSON.stringify(value)}, received ${JSON.stringify(payload?.[key])}`);
    }
    if (response.headers.get("set-cookie")) throw new Error(`${name}: intake must not create a session`);
    checks++;
    console.log(`ok - ${name}`);
  }

  const body = (value) => JSON.stringify(value);
  const tokenError = { error: "접수 토큰을 확인해 주세요." };

  await check("intake rejects a missing token", { headers: { "Content-Type": "application/json" }, body: body({ text: card, receivedAt }) }, 401, tokenError);
  await check("intake rejects a wrong token", { headers: { ...bearer, Authorization: `Bearer ${bankNotificationToken}x` }, body: body({ text: card, receivedAt }) }, 401, tokenError);
  await check("intake rejects a non-Bearer token", { headers: { ...bearer, Authorization: bankNotificationToken }, body: body({ text: card, receivedAt }) }, 401, tokenError);
  await check("intake does not accept an app session instead of the token", { headers: { "Content-Type": "application/json", Cookie: sessionCookie }, body: body({ text: card, receivedAt }) }, 401, tokenError);
  await check("intake rejects malformed JSON", { headers: bearer, body: "{broken" }, 400, { error: "요청 형식을 확인해 주세요." });
  await check("intake rejects a missing body text", { headers: bearer, body: body({ receivedAt }) }, 400, { error: "알림 본문을 확인해 주세요." });
  await check("intake rejects a received time without time zone", { headers: bearer, body: body({ text: card, receivedAt: "2026-11-03T13:20:00" }) }, 400, { error: "수신 시각을 확인해 주세요." });
  await check("intake rejects an oversized body text", { headers: bearer, body: body({ text: "가".repeat(1001), receivedAt }) }, 400, { error: "알림 본문이 너무 깁니다." });
  await check("intake ignores card cancellations without storing", { headers: bearer, body: body({ text: "Debit승인취소 SAMPLE USER님(**01) 02-11-2026/12:26/31,000/.OP*Sample Ride,계좌잔액 350,000(VND)", receivedAt }) }, 200, { status: "ignored", kind: "card_cancellation" });
  await check("intake ignores deposits without storing", { headers: bearer, body: body({ text: "계좌번호 **1234 입금 + VND 600,000. 사용 가능한 잔액. VND 800,000.", receivedAt }) }, 200, { status: "ignored", kind: "account_deposit" });
  await check("intake reaches storage for a card approval without a session", { headers: bearer, body: body({ text: card, receivedAt }) }, 503, { error: "Supabase 환경변수가 설정되지 않았습니다." });
  await check("intake reaches storage for an unparsed notification", { headers: bearer, body: body({ text: "알 수 없는 알림", receivedAt }) }, 503, { error: "Supabase 환경변수가 설정되지 않았습니다." });
  await check("intake still blocks external browser origins", { headers: { ...bearer, Origin: "https://foreign.example" }, body: body({ text: card, receivedAt }) }, 403, { error: "같은 출처의 요청만 허용됩니다." });
  await check("token exception is limited to intake POST", { method: "GET", headers: { Authorization: bearer.Authorization } }, 401, { error: "로그인이 필요합니다." });
  await check("token does not open other bank notification APIs", { path: "/api/bank-notifications", headers: bearer, body: body({}) }, 401, { error: "로그인이 필요합니다." });

  console.log(`bank notification intake checks passed: ${checks}`);
}

async function assertBankNotificationQueueRequiresSession() {
  // 분류 대기 목록·무시는 앱 세션이 필요하다. 단축어 토큰으로는 열리지 않는다.
  for (const [method, path] of [["GET", "/api/bank-notifications"], ["PATCH", `/api/bank-notifications/${SMOKE_UUID}`], ["GET", "/api/bank-memo-rules"], ["POST", "/api/bank-memo-rules"], ["PATCH", `/api/bank-memo-rules/${SMOKE_UUID}`], ["DELETE", `/api/bank-memo-rules/${SMOKE_UUID}`]]) {
    for (const headers of [{}, { Authorization: `Bearer ${bankNotificationToken}` }]) {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        redirect: "manual",
        headers: { "Content-Type": "application/json", ...headers },
        ...(method === "PATCH" ? { body: JSON.stringify({ status: "dismissed" }) } : method === "POST" ? { body: JSON.stringify({ keyword: "shopee", memo: "쇼피" }) } : {}),
      });
      const payload = await response.json();

      if (response.status !== 401 || payload?.error !== "로그인이 필요합니다.") {
        throw new Error(`${method} ${path} without a session must be 401, received ${response.status}`);
      }
    }
  }

  console.log("ok - bank notification queue requires an app session, not the shortcut token");
}

function assertStatus(response, expected, name) {
  if (response.status !== expected) throw new Error(`${name}: expected ${expected}, received ${response.status}`);
}

function formatFailure(message) {
  const exitMessage = serverExit
    ? `\nserver exit: code=${serverExit.code ?? "null"} signal=${serverExit.signal ?? "null"}`
    : "";
  const logMessage = serverLogs.length > 0
    ? `\nserver logs:\n${serverLogs.join("")}`
    : "";

  return `${message}${exitMessage}${logMessage}`;
}
