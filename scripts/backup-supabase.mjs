#!/usr/bin/env node

import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { createClient } from "@supabase/supabase-js";

const TABLES = [
  "transactions",
  "electric_meter_readings",
  "exchange_rate_logs",
  "app_settings",
];
const PAGE_SIZE = 1_000;

const outputRootArgument = process.argv[2];

if (!outputRootArgument) {
  throw new Error("Usage: node scripts/backup-supabase.mjs <output-directory>");
}

const env = await readLocalEnv(path.resolve(".env.local"));
const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("Supabase backup credentials are not configured in .env.local");
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});
const exports = [];
const tableRows = new Map();

for (const table of TABLES) {
  const rows = await fetchAllRows(table);
  tableRows.set(table, rows);
}

const timestamp = new Date().toISOString().replaceAll(":", "").replaceAll("-", "").replace(".000", "");
const outputDirectory = path.join(path.resolve(outputRootArgument), timestamp);
await mkdir(outputDirectory, { recursive: true });

for (const table of TABLES) {
  const rows = tableRows.get(table) ?? [];
  const fileName = `${table}.json`;
  const contents = `${JSON.stringify(rows, null, 2)}\n`;
  const target = path.join(outputDirectory, fileName);
  await writeFile(target, contents, "utf8");
  exports.push({
    table,
    rows: rows.length,
    file: fileName,
    sha256: createHash("sha256").update(contents).digest("hex"),
  });
}

const manifest = {
  created_at_utc: new Date().toISOString(),
  project_ref: new URL(supabaseUrl).hostname.split(".")[0],
  format_version: 1,
  exports,
};

await writeFile(
  path.join(outputDirectory, "manifest.json"),
  `${JSON.stringify(manifest, null, 2)}\n`,
  "utf8",
);

console.log(`backup_directory=${outputDirectory}`);
for (const item of exports) {
  console.log(`${item.table}: rows=${item.rows} sha256=${item.sha256}`);
}

async function fetchAllRows(table) {
  const rows = [];

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      // 페이지 사이에 행이 빠지거나 겹치지 않도록 기본키 순서로 읽는다.
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      throw new Error(`Failed to back up ${table}: ${error.message}`);
    }

    const page = data ?? [];
    rows.push(...page);

    if (page.length < PAGE_SIZE) {
      return rows;
    }
  }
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
