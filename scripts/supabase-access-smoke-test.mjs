#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import path from "node:path";

import { createClient } from "@supabase/supabase-js";

const TABLES = [
  "transactions",
  "electric_meter_readings",
  "exchange_rate_logs",
  "bank_notifications",
  "bank_memo_rules",
  "account_balance",
  "account_deposits",
];
const env = await readLocalEnv(path.resolve(".env.local"));
const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !anonKey || !serviceRoleKey) {
  throw new Error("Supabase access-test credentials are not configured in .env.local");
}

const anon = createClient(supabaseUrl, anonKey, clientOptions());
const serviceRole = createClient(supabaseUrl, serviceRoleKey, clientOptions());

for (const table of TABLES) {
  const anonymousResult = await anon.from(table).select("id").limit(1);

  if (!anonymousResult.error && (anonymousResult.data?.length ?? 0) > 0) {
    throw new Error(`${table}: anonymous role returned application data`);
  }

  const serviceResult = await serviceRole
    .from(table)
    .select("id", { count: "exact", head: true });

  if (serviceResult.error) {
    throw new Error(`${table}: service role check failed (${serviceResult.error.code ?? "unknown"})`);
  }

  const anonymousStatus = anonymousResult.error
    ? `denied:${anonymousResult.error.code ?? "unknown"}`
    : "zero_rows";
  console.log(`${table}: anonymous=${anonymousStatus} service_role_count=${serviceResult.count ?? 0}`);
}

const rpcCases = [
  {
    name: "replace_transactions",
    args: {
      p_scope: "invalid",
      p_from: null,
      p_to: null,
      p_transactions: [],
    },
  },
  {
    name: "replace_transactions",
    args: {
      p_scope: "invalid",
      p_from: null,
      p_to: null,
      p_transactions: [],
      p_expected_existing_count: 0,
    },
  },
  {
    name: "upsert_electric_reading",
    args: {
      p_reading_date: null,
      p_meter_value: null,
      p_rate_vnd_per_unit: null,
      p_vnd_to_krw: null,
    },
  },
  {
    name: "update_electric_reading",
    args: {
      p_id: null,
      p_meter_value: null,
      p_reading_date: null,
    },
  },
];

for (const rpcCase of rpcCases) {
  const anonymousResult = await anon.rpc(rpcCase.name, rpcCase.args);

  const anonymousDenied = anonymousResult.error
    && (anonymousResult.error.code === "42501" || anonymousResult.error.code === "PGRST202");

  if (!anonymousDenied) {
    throw new Error(`${rpcCase.name}: anonymous execute was not denied`);
  }

  const serviceResult = await serviceRole.rpc(rpcCase.name, rpcCase.args);

  if (!serviceResult.error || serviceResult.error.code === "42501") {
    throw new Error(`${rpcCase.name}: service role could not execute validation path`);
  }

  console.log(`${rpcCase.name}: anonymous=denied:${anonymousResult.error.code} service_role=validation_error:${serviceResult.error.code ?? "unknown"}`);
}

// 계좌 잔고 함수 (Task 106). set_account_balance는 쓰기라 anon 거부만 확인하고 service role로는 부르지 않는다.
for (const [name, args] of [["get_account_balance", {}], ["set_account_balance", { p_amount_vnd: null }]]) {
  const anonymousResult = await anon.rpc(name, args);
  if (!anonymousResult.error || !["42501", "PGRST202"].includes(anonymousResult.error.code)) {
    throw new Error(`${name}: anonymous execute was not denied`);
  }
  console.log(`${name}: anonymous=denied:${anonymousResult.error.code}`);
}

const balanceResult = await serviceRole.rpc("get_account_balance");
if (balanceResult.error || !Array.isArray(balanceResult.data)) {
  throw new Error(`get_account_balance: service role read failed (${balanceResult.error?.code ?? "unknown"})`);
}
console.log(`get_account_balance: service_role=ok rows=${balanceResult.data.length}`);

console.log("supabase access smoke test passed");

function clientOptions() {
  return {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  };
}

async function readLocalEnv(filePath) {
  const contents = await readFile(filePath, "utf8");
  const values = {};

  for (const line of contents.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);

    if (!match) {
      continue;
    }

    const [, key, rawValue] = match;
    values[key] = unquote(rawValue);
  }

  return values;
}

function unquote(value) {
  if (
    (value.startsWith('"') && value.endsWith('"'))
    || (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }

  return value;
}
