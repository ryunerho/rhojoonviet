import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";

import type { DbExcelScope } from "@/types/db-excel";

const TOKEN_VERSION = 2;
const TOKEN_MAX_AGE_SECONDS = 10 * 60;
const TOKEN_CONTEXT = "rhojoonviet:transaction-import-preview:";

type ImportPreviewTokenPayload = {
  v: typeof TOKEN_VERSION;
  exp: number;
  scope: DbExcelScope;
  currency: string;
  from: string | null;
  to: string | null;
  fileSha256: string;
  expectedExistingRows: number;
};

type CreateImportPreviewTokenInput = Omit<ImportPreviewTokenPayload, "v" | "exp">;

export function hashImportFile(arrayBuffer: ArrayBuffer) {
  return createHash("sha256").update(Buffer.from(arrayBuffer)).digest("base64url");
}

export function createImportPreviewToken(input: CreateImportPreviewTokenInput, secret: string) {
  const payload: ImportPreviewTokenPayload = {
    v: TOKEN_VERSION,
    exp: Math.floor(Date.now() / 1000) + TOKEN_MAX_AGE_SECONDS,
    ...input,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = sign(encodedPayload, secret);

  return `${encodedPayload}.${signature}`;
}

export function validateImportPreviewToken(
  token: string,
  expected: Pick<ImportPreviewTokenPayload, "scope" | "currency" | "from" | "to" | "fileSha256">,
  secret: string,
): ImportPreviewTokenPayload | null {
  const [encodedPayload, signature, extra] = token.split(".");

  if (!encodedPayload || !signature || extra || !verify(encodedPayload, signature, secret)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8")) as Partial<ImportPreviewTokenPayload>;

    if (
      payload.v !== TOKEN_VERSION
      || typeof payload.exp !== "number"
      || payload.exp <= Math.floor(Date.now() / 1000)
      || (payload.scope !== "all" && payload.scope !== "range")
      || typeof payload.currency !== "string"
      || (payload.from !== null && typeof payload.from !== "string")
      || (payload.to !== null && typeof payload.to !== "string")
      || typeof payload.fileSha256 !== "string"
      || !Number.isSafeInteger(payload.expectedExistingRows)
      || (payload.expectedExistingRows ?? -1) < 0
    ) {
      return null;
    }

    if (
      payload.scope !== expected.scope
      || payload.currency !== expected.currency
      || payload.from !== expected.from
      || payload.to !== expected.to
      || payload.fileSha256 !== expected.fileSha256
    ) {
      return null;
    }

    return payload as ImportPreviewTokenPayload;
  } catch {
    return null;
  }
}

function sign(encodedPayload: string, secret: string) {
  return createHmac("sha256", secret).update(`${TOKEN_CONTEXT}${encodedPayload}`).digest("base64url");
}

function verify(encodedPayload: string, signature: string, secret: string) {
  try {
    const actual = Buffer.from(signature, "base64url");
    const expected = Buffer.from(sign(encodedPayload, secret), "base64url");

    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
