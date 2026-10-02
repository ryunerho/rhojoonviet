"use client";

import { useSyncExternalStore } from "react";
import { getPullRefreshMode } from "@/lib/pwa/pull-refresh";

function subscribe(onChange: () => void) {
  const media = window.matchMedia("(display-mode: standalone)");
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function snapshot() {
  const standalone = window.matchMedia("(display-mode: standalone)").matches
    || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return getPullRefreshMode(navigator.userAgent, navigator.maxTouchPoints, standalone);
}

export function usePullRefreshMode() {
  return useSyncExternalStore(subscribe, snapshot, () => "custom" as const);
}
