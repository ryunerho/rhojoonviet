export type ThemePreference = "system" | "light" | "dark";

export const THEME_STORAGE_KEY = "rhojoonviet.theme";
export const THEME_CHANGE_EVENT = "rhojoonviet-theme-change";
export const LIGHT_THEME_COLOR = "#0f7e5f";
export const DARK_THEME_COLOR = "#0f1419";

const OVERRIDE_META_SELECTOR = 'meta[data-app-theme-color="true"]';

export function normalizeThemePreference(value: unknown): ThemePreference {
  if (value === "light" || value === "dark" || value === "system") {
    return value;
  }
  return "system";
}

export function readStoredThemePreference(storage?: Pick<Storage, "getItem"> | null): ThemePreference {
  if (!storage) {
    return "system";
  }

  try {
    return normalizeThemePreference(storage.getItem(THEME_STORAGE_KEY));
  } catch {
    return "system";
  }
}

export function writeStoredThemePreference(
  preference: ThemePreference,
  storage?: Pick<Storage, "setItem" | "removeItem"> | null,
): void {
  if (!storage) {
    return;
  }

  try {
    if (preference === "system") {
      storage.removeItem(THEME_STORAGE_KEY);
    } else {
      storage.setItem(THEME_STORAGE_KEY, preference);
    }
  } catch {
    // 저장소 접근이 제한된 환경(사파리 개인정보 보호 모드 등)에서는 메모리 상태만 적용한다.
  }
}

export function resolveThemeColor(preference: ThemePreference, systemPrefersDark: boolean): string {
  if (preference === "dark") return DARK_THEME_COLOR;
  if (preference === "light") return LIGHT_THEME_COLOR;
  return systemPrefersDark ? DARK_THEME_COLOR : LIGHT_THEME_COLOR;
}

type ThemeDocument = Pick<Document, "documentElement" | "head" | "querySelector" | "createElement">;

export function applyThemePreference(
  preference: ThemePreference,
  doc?: ThemeDocument | null,
  systemPrefersDark = false,
): void {
  if (!doc) {
    return;
  }

  const normalized = normalizeThemePreference(preference);
  const existingOverride = doc.querySelector(OVERRIDE_META_SELECTOR);

  if (normalized === "system") {
    delete doc.documentElement.dataset.theme;
    existingOverride?.remove();
    return;
  }

  doc.documentElement.dataset.theme = normalized;
  const color = resolveThemeColor(normalized, systemPrefersDark);
  if (existingOverride) {
    existingOverride.setAttribute("content", color);
  } else if (doc.head) {
    const meta = doc.createElement("meta");
    meta.setAttribute("name", "theme-color");
    meta.setAttribute("content", color);
    meta.setAttribute("data-app-theme-color", "true");
    doc.head.appendChild(meta);
  }
}

/**
 * 첫 페인트 전 저장된 테마(light/dark)를 html[data-theme]과 theme-color 메타에 즉시 반영해
 * 초기 화면 깜빡임(FOUC)을 방지한다.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="light"||t==="dark"){document.documentElement.dataset.theme=t;var m=document.createElement("meta");m.setAttribute("name","theme-color");m.setAttribute("content",t==="dark"?"${DARK_THEME_COLOR}":"${LIGHT_THEME_COLOR}");m.setAttribute("data-app-theme-color","true");document.head.appendChild(m);}}catch(e){}})();`;
