"use client";

const APP_SHELL_CACHE_PREFIX = "rhojoonviet-shell-";

export async function clearPwaAppShellCache() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.controller?.postMessage({ type: "CLEAR_APP_CACHE" });
  }

  if (!("caches" in window)) {
    return;
  }

  const keys = await caches.keys();
  await Promise.all(
    keys
      .filter((key) => key.startsWith(APP_SHELL_CACHE_PREFIX))
      .map((key) => caches.delete(key)),
  );
}
