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
    name: "PATCH /api/transactions/:id validates update body",
    method: "PATCH",
    path: "/api/transactions/route-smoke-id",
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
    name: "PATCH /api/electric-readings/:id validates meter body",
    method: "PATCH",
    path: "/api/electric-readings/route-smoke-id",
    json: {},
    status: 400,
    error: "계량기 수치는 0 이상의 숫자이며 소수점 둘째 자리까지만 입력할 수 있습니다.",
  },
];

try {
  await waitForServer();
  await assertAuthenticationBoundary();
  sessionCookie = await login();
  await assertOriginBoundary();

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
