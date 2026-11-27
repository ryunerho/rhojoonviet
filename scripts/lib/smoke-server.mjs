import { setTimeout as delay } from "node:timers/promises";

const MAX_LOG_CHUNKS = 60;

export function createServerState() {
  return { logs: [], exit: null };
}

export function appendLog(state, chunk) {
  state.logs.push(chunk.toString());

  if (state.logs.length > MAX_LOG_CHUNKS) {
    state.logs.shift();
  }
}

export async function waitForServer(state, { baseUrl, startupLabel }) {
  const deadline = Date.now() + 30_000;

  while (Date.now() < deadline) {
    if (state.exit) {
      throw new Error(formatFailure(state, `Next server exited before ${startupLabel} started.`));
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

  throw new Error(formatFailure(state, `Next server did not become ready at ${baseUrl}.`));
}

export async function stopServer(state, server) {
  if (state.exit) {
    return;
  }

  server.kill("SIGTERM");
  await delay(1_000);

  if (!state.exit) {
    server.kill("SIGKILL");
  }
}

export function formatFailure(state, message) {
  const exitMessage = state.exit
    ? `\nserver exit: code=${state.exit.code ?? "null"} signal=${state.exit.signal ?? "null"}`
    : "";
  const logMessage = state.logs.length > 0 ? `\nserver logs:\n${state.logs.join("")}` : "";

  return `${message}${exitMessage}${logMessage}`;
}
