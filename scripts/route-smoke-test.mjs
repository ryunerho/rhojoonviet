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

function formatFailure(message) {
  const exitMessage = serverExit
    ? `\nserver exit: code=${serverExit.code ?? "null"} signal=${serverExit.signal ?? "null"}`
    : "";
  const logMessage = serverLogs.length > 0
    ? `\nserver logs:\n${serverLogs.join("")}`
    : "";

  return `${message}${exitMessage}${logMessage}`;
}
