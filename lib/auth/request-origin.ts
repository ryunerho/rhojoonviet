const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Additional browser-origin boundary; authentication is still required. */
export function isAllowedRequestOrigin(request: Pick<Request, "method" | "url" | "headers">) {
  if (SAFE_METHODS.has(request.method.toUpperCase())) {
    return true;
  }

  const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();

  if (fetchSite === "cross-site" || fetchSite === "same-site") {
    return false;
  }

  const origin = request.headers.get("origin");

  // Preserve existing non-browser callers. This is not a CSRF token policy.
  if (origin === null) {
    return true;
  }

  try {
    const source = new URL(origin);

    // Origin must be one serialized HTTP(S) origin, without a path or credentials.
    if (!/^https?:$/.test(source.protocol) || source.origin !== origin) {
      return false;
    }

    const target = new URL(request.url);
    const host = request.headers.get("host");

    if (host !== null) {
      if (!host || /[\s,\/\\?#@]/.test(host)) {
        return false;
      }

      // Next may normalize request.url to its internal hostname. Use the actual
      // Host with the runtime URL protocol. Next/platform transport normalization
      // remains an upstream boundary; we do not read forwarded headers ourselves.
      const authority = new URL(`${target.protocol}//${host}`);
      return source.origin === authority.origin;
    }

    return source.origin === target.origin;
  } catch {
    return false;
  }
}
