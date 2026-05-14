export const SESSION_COOKIE_NAME = "rhojoonviet_session";

const DEFAULT_MAX_AGE_DAYS = 30;

type SessionPayload = {
  v: 1;
  iat: number;
  exp: number;
};

export function getSessionMaxAgeSeconds() {
  const configuredDays = Number(process.env.APP_ACCESS_MAX_AGE_DAYS ?? DEFAULT_MAX_AGE_DAYS);
  const days = Number.isFinite(configuredDays) && configuredDays > 0
    ? configuredDays
    : DEFAULT_MAX_AGE_DAYS;

  return Math.floor(days * 24 * 60 * 60);
}

export async function createSessionToken(secret: string, maxAgeSeconds = getSessionMaxAgeSeconds()) {
  const now = getUnixTime();
  const payload: SessionPayload = {
    v: 1,
    iat: now,
    exp: now + maxAgeSeconds,
  };
  const encodedPayload = encodeBase64Url(JSON.stringify(payload));
  const signature = await sign(encodedPayload, secret);

  return `${encodedPayload}.${signature}`;
}

export async function validateSessionToken(token: string | undefined, secret: string) {
  if (!token || !secret) {
    return false;
  }

  const [encodedPayload, signature] = token.split(".");

  if (!encodedPayload || !signature) {
    return false;
  }

  const isVerified = await verify(encodedPayload, signature, secret);

  if (!isVerified) {
    return false;
  }

  const payload = parsePayload(encodedPayload);

  if (!payload) {
    return false;
  }

  return payload.exp > getUnixTime();
}

function getUnixTime() {
  return Math.floor(Date.now() / 1000);
}

async function sign(value: string, secret: string) {
  const key = await importHmacKey(secret);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));

  return encodeBytesBase64Url(new Uint8Array(signature));
}

async function verify(value: string, signature: string, secret: string) {
  try {
    const key = await importHmacKey(secret);

    return crypto.subtle.verify(
      "HMAC",
      key,
      decodeBase64UrlBytes(signature),
      new TextEncoder().encode(value),
    );
  } catch {
    return false;
  }
}

function importHmacKey(secret: string) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

function parsePayload(encodedPayload: string): SessionPayload | null {
  try {
    const payload = JSON.parse(decodeBase64UrlString(encodedPayload)) as Partial<SessionPayload>;

    if (payload.v !== 1 || typeof payload.iat !== "number" || typeof payload.exp !== "number") {
      return null;
    }

    return payload as SessionPayload;
  } catch {
    return null;
  }
}

function encodeBase64Url(value: string) {
  return encodeBytesBase64Url(new TextEncoder().encode(value));
}

function encodeBytesBase64Url(bytes: Uint8Array) {
  let binary = "";

  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index]);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function decodeBase64UrlString(value: string) {
  return new TextDecoder().decode(decodeBase64UrlBytes(value));
}

function decodeBase64UrlBytes(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes;
}
