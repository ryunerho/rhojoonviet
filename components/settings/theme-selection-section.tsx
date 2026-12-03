"use client";

import { useEffect, useSyncExternalStore } from "react";

import {
  applyThemePreference,
  readStoredThemePreference,
  THEME_CHANGE_EVENT,
  THEME_STORAGE_KEY,
  writeStoredThemePreference,
  type ThemePreference,
} from "@/lib/ui/theme";

const THEME_OPTIONS: ReadonlyArray<{ value: ThemePreference; label: string }> = [
  { value: "system", label: "기기 자동" },
  { value: "light", label: "라이트" },
  { value: "dark", label: "다크" },
];

function subscribeTheme(onChange: () => void) {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === THEME_STORAGE_KEY) {
      onChange();
    }
  };

  window.addEventListener("storage", handleStorage);
  window.addEventListener(THEME_CHANGE_EVENT, onChange);

  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(THEME_CHANGE_EVENT, onChange);
  };
}

function getThemeSnapshot(): ThemePreference {
  if (typeof window === "undefined") {
    return "system";
  }
  return readStoredThemePreference(window.localStorage);
}

function getServerThemeSnapshot(): ThemePreference {
  return "system";
}

export function ThemeSelectionSection() {
  const preference = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );

  useEffect(() => {
    const prefersDark = typeof window !== "undefined"
      && typeof window.matchMedia === "function"
      && window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyThemePreference(preference, document, prefersDark);
  }, [preference]);

  function selectTheme(next: ThemePreference) {
    if (typeof window === "undefined") return;
    writeStoredThemePreference(next, window.localStorage);
    const prefersDark = typeof window.matchMedia === "function"
      && window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyThemePreference(next, document, prefersDark);
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }

  return (
    <section className="space-y-3 border-t border-[var(--border)] pt-4">
      <div>
        <h2 className="font-semibold text-[var(--foreground)]">화면 모드</h2>
        <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
          기기 설정에 따라 자동 전환하거나 라이트·다크 모드를 직접 선택합니다.
        </p>
      </div>

      <div className="grid grid-cols-3 rounded-md bg-[var(--surface-subtle)] p-1" role="group" aria-label="화면 모드 선택">
        {THEME_OPTIONS.map((option) => {
          const active = preference === option.value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => selectTheme(option.value)}
              className={[
                "h-11 rounded-md text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                active
                  ? "bg-[var(--surface)] text-[var(--foreground)] shadow-sm"
                  : "text-[var(--text-muted)] hover:text-[var(--foreground)]",
              ].join(" ")}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </section>
  );
}
