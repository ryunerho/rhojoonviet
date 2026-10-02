#!/usr/bin/env node

import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const npmCli = process.env.npm_execpath;

if (!npmCli) {
  throw new Error("Run this check with npm run verify:isolated.");
}

// Explicit empty values prevent Next.js from loading production credentials
// from .env.local. The parent shell and the file itself remain unchanged.
const env = {
  ...process.env,
  NODE_ENV: "production",
  NEXT_TELEMETRY_DISABLED: "1",
  NEXT_PUBLIC_SUPABASE_URL: "",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
  SUPABASE_SERVICE_ROLE_KEY: "",
  APP_ACCESS_PASSWORD: "",
  APP_SESSION_SECRET: "",
  OPEN_EXCHANGE_APP_ID: "",
  OPEN_EXCHANGE_BASE_URL: "http://127.0.0.1:9",
  ERAPI_EXCHANGE_RATE_URL: "http://127.0.0.1:9",
  SUPABASE_ACCESS_TOKEN: "",
  SUPABASE_DB_PASSWORD: "",
  DATABASE_URL: "",
  PGPASSWORD: "",
  VERCEL_TOKEN: "",
  VERCEL_OIDC_TOKEN: "",
};

// Keep every documented app setting explicitly empty so Next.js cannot restore
// a value from .env.local when an optional setting is added to the template.
const template = readFileSync(new URL("../.env.example", import.meta.url), "utf8");
for (const match of template.matchAll(/^([A-Z][A-Z0-9_]*)=/gm)) {
  env[match[1]] = "";
}
env.OPEN_EXCHANGE_BASE_URL = "http://127.0.0.1:9";
env.ERAPI_EXCHANGE_RATE_URL = "http://127.0.0.1:9";

const cwd = fileURLToPath(new URL("../", import.meta.url));

console.log("Running lint and tests with production credentials disabled.");
console.log("Exchange-rate providers are restricted to loopback for this run.");

for (const args of [["run", "lint"], ["test"]]) {
  const code = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [npmCli, ...args], {
      cwd,
      env,
      stdio: "inherit",
      windowsHide: true,
    });

    child.once("error", reject);
    child.once("exit", (exitCode) => resolve(exitCode ?? 1));
  });

  if (code !== 0) {
    process.exitCode = code;
    break;
  }
}
