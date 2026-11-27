#!/usr/bin/env node

import { spawn } from "node:child_process";
import { appendLog, createServerState, stopServer, waitForServer } from "./lib/smoke-server.mjs";

const host = "127.0.0.1";
const port = Number(process.env.AUTH_CONFIG_SMOKE_TEST_PORT ?? 3211);
const baseUrl = `http://${host}:${port}`;
const serverState = createServerState();

const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", host, "-p", String(port)],
  {
    cwd: process.cwd(),
    env: {
      ...process.env,
      APP_ACCESS_PASSWORD: "",
      APP_SESSION_SECRET: "",
      BANK_NOTIFICATION_TOKEN: "",
      NEXT_TELEMETRY_DISABLED: "1",
      PORT: String(port),
    },
    stdio: ["ignore", "pipe", "pipe"],
  },
);

server.stdout.on("data", (chunk) => appendLog(serverState, chunk));
server.stderr.on("data", (chunk) => appendLog(serverState, chunk));
server.on("exit", (code, signal) => {
  serverState.exit = { code, signal };
});

try {
  await waitForServer(serverState, { baseUrl, startupLabel: "auth config test" });

  const apiResponse = await fetch(`${baseUrl}/api/transactions/calendar?month=2026-08`, {
    redirect: "manual",
  });
  const apiPayload = await apiResponse.json();

  if (apiResponse.status !== 503 || apiPayload?.error !== "운영 접근 제어가 설정되지 않았습니다.") {
    throw new Error(`misconfigured production API did not fail closed: ${apiResponse.status}`);
  }

  const pageResponse = await fetch(`${baseUrl}/`, { redirect: "manual" });
  const location = pageResponse.headers.get("location") ?? "";

  if (pageResponse.status !== 307 || !location.startsWith("/login?error=config")) {
    throw new Error(`misconfigured production page did not redirect to config error: ${pageResponse.status}`);
  }

  // 토큰이 설정되지 않으면 단축어 접수 경로도 거부한다(fail-closed).
  const intakeResponse = await fetch(`${baseUrl}/api/bank-notifications/intake`, {
    method: "POST",
    redirect: "manual",
    headers: { Authorization: "Bearer ", "Content-Type": "application/json" },
    body: JSON.stringify({ text: "x", receivedAt: "2026-11-03T13:20:00+07:00" }),
  });
  const intakePayload = await intakeResponse.json();

  if (intakeResponse.status !== 503 || intakePayload?.error !== "알림 접수가 설정되지 않았습니다.") {
    throw new Error(`bank notification intake without a token did not fail closed: ${intakeResponse.status}`);
  }

  console.log("auth configuration smoke test passed");
} finally {
  await stopServer(serverState, server);
}
