// Task 32 임시 진단 도구.
// iPhone에서 소비 입력 시트의 키보드·커서 문제 원인을 찾기 위해
// 터치·클릭·포커스 이벤트 순서와 키보드 표시 여부(visualViewport 높이)를 기록한다.
// 켜져 있을 때만 이벤트를 듣는다. 원인을 고친 뒤 이 파일과 패널을 지운다.

export const KEYBOARD_DEBUG_STORAGE_KEY = "rhojoonviet.kbdebug";

const MAX_ENTRIES = 300;
const EVENT_TYPES = [
  "pointerdown",
  "pointerup",
  "pointercancel",
  "touchstart",
  "touchend",
  "touchcancel",
  "click",
  "dblclick",
  "contextmenu",
  "focusin",
  "focusout",
] as const;

export type KeyboardDebugEntry = {
  id: number;
  time: number;
  kind: string;
  target: string;
  activeBefore: string;
  // 앱 핸들러가 실행된 뒤의 값. 이벤트가 window까지 올라오지 않으면 "?"로 남는다.
  activeAfter: string;
  prevented: boolean | null;
  detail: string;
};

export type KeyboardDebugSnapshot = {
  enabled: boolean;
  entries: readonly KeyboardDebugEntry[];
};

type ElementLike = {
  tagName?: string;
  getAttribute?: (name: string) => string | null;
} | null | undefined;

export function describeElement(element: ElementLike): string {
  if (!element || typeof element.tagName !== "string") {
    return "-";
  }

  const tag = element.tagName.toLowerCase();
  const attr = (name: string) => element.getAttribute?.(name) ?? null;

  if (tag === "body" || tag === "html") {
    return tag;
  }

  if (attr("data-quick-add-amount") !== null) {
    return "input[amount]";
  }

  if (tag === "input" && attr("aria-hidden") === "true") {
    return "input[proxy]";
  }

  const role = attr("role");
  const type = tag === "input" ? attr("type") ?? attr("inputmode") : null;
  const label = attr("aria-label");
  let text = tag;

  if (type) text += `[${type}]`;
  if (role) text += `[${role}]`;
  // 날짜 칸 라벨은 "날짜, 금액. ..." 형식이라 쉼표 앞(날짜)만 남겨 금액이 기록되지 않게 한다.
  if (label) text += ` "${label.split(",")[0].slice(0, 14)}"`;

  return text;
}

export function resolveKeyboardDebugFlag(search: string, stored: string | null) {
  const value = new URLSearchParams(search).get("kbdebug");

  if (value === "1") return { enabled: true, persist: "1" as const };
  if (value === "0") return { enabled: false, persist: null };

  return { enabled: stored === "1", persist: undefined };
}

export function formatKeyboardDebugEntries(entries: readonly KeyboardDebugEntry[]) {
  const start = entries[0]?.time ?? 0;
  let previous = start;

  return entries.map((entry) => {
    const at = Math.round(entry.time - start);
    const delta = Math.round(entry.time - previous);
    previous = entry.time;
    const prevented = entry.prevented === null ? "" : entry.prevented ? " PD" : "";
    const active = entry.activeBefore === entry.activeAfter || entry.activeAfter === "?"
      ? entry.activeBefore
      : `${entry.activeBefore}→${entry.activeAfter}`;
    const detail = entry.detail ? ` ${entry.detail}` : "";

    return `${at} (+${delta}) ${entry.kind}${prevented} @${entry.target} a=${active}${detail}`;
  }).join("\n");
}

const SERVER_SNAPSHOT: KeyboardDebugSnapshot = { enabled: false, entries: [] };

let snapshot: KeyboardDebugSnapshot = SERVER_SNAPSHOT;
let entries: KeyboardDebugEntry[] = [];
let enabled = false;
let nextId = 1;
let notifyScheduled = false;
const listeners = new Set<() => void>();

function publish() {
  notifyScheduled = false;
  snapshot = { enabled, entries: entries.slice() };
  listeners.forEach((listener) => listener());
}

// 패널을 이벤트마다 즉시 다시 그리면 측정하려는 탭 처리 시간이 바뀔 수 있어 한 프레임에 모아 그린다.
function schedulePublish() {
  if (notifyScheduled) return;
  notifyScheduled = true;

  if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
    window.requestAnimationFrame(publish);
  } else {
    publish();
  }
}

export function subscribeKeyboardDebug(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getKeyboardDebugSnapshot() {
  return snapshot;
}

export function getKeyboardDebugServerSnapshot() {
  return SERVER_SNAPSHOT;
}

function now() {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function activeElementText() {
  return typeof document === "undefined" ? "-" : describeElement(document.activeElement);
}

function pushEntry(entry: Omit<KeyboardDebugEntry, "id">) {
  const next = { ...entry, id: nextId++ };
  entries.push(next);

  if (entries.length > MAX_ENTRIES) {
    entries = entries.slice(entries.length - MAX_ENTRIES);
  }

  schedulePublish();
  return next;
}

export function setKeyboardDebugEnabled(next: boolean) {
  try {
    if (next) {
      window.localStorage.setItem(KEYBOARD_DEBUG_STORAGE_KEY, "1");
    } else {
      window.localStorage.removeItem(KEYBOARD_DEBUG_STORAGE_KEY);
    }
  } catch {
    // 저장소를 쓸 수 없어도 이번 화면에서는 켜고 끌 수 있다.
  }

  enabled = next;
  if (!next) entries = [];
  schedulePublish();
}

export function initKeyboardDebugFromLocation() {
  let stored: string | null = null;

  try {
    stored = window.localStorage.getItem(KEYBOARD_DEBUG_STORAGE_KEY);
  } catch {
    stored = null;
  }

  const flag = resolveKeyboardDebugFlag(window.location.search, stored);

  if (flag.persist !== undefined) {
    setKeyboardDebugEnabled(flag.enabled);
  } else if (flag.enabled !== enabled) {
    enabled = flag.enabled;
    schedulePublish();
  }
}

export function clearKeyboardDebugEntries() {
  entries = [];
  schedulePublish();
}

// 앱 코드가 포커스를 준 순간을 기록한다. 어느 이벤트 처리 안에서 불렸는지(window.event)와
// 브라우저가 사용자 동작으로 보는지(userActivation)를 같이 남긴다.
export function markKeyboardDebug(label: string) {
  if (!enabled || typeof window === "undefined") return;

  const currentEvent = (window as Window & { event?: Event }).event;
  const activation = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
  const parts = [label, `in=${currentEvent?.type ?? "none"}`];

  if (activation) parts.push(`ua=${activation.isActive ? "active" : "inactive"}`);

  const active = activeElementText();
  pushEntry({
    time: now(),
    kind: "mark",
    target: "-",
    activeBefore: active,
    activeAfter: active,
    prevented: null,
    detail: parts.join(" "),
  });
}

function eventDetail(event: Event) {
  if ("pointerType" in event) {
    return `pt=${(event as PointerEvent).pointerType}`;
  }

  if ("touches" in event) {
    return `touches=${(event as TouchEvent).touches.length}`;
  }

  if (event.type === "focusin" || event.type === "focusout") {
    return `rel=${describeElement((event as FocusEvent).relatedTarget as Element | null)}`;
  }

  return "";
}

function viewportText() {
  const viewport = window.visualViewport;
  const height = viewport ? Math.round(viewport.height) : null;

  return `vv=${height ?? "?"} inner=${window.innerHeight}`;
}

export function getKeyboardDebugHeader() {
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
    || window.matchMedia?.("(display-mode: standalone)").matches === true;

  return [
    `kbdebug ${new Date().toISOString()}`,
    `standalone=${standalone} ${viewportText()}`,
    navigator.userAgent,
    "형식: ms (+간격) 이벤트[PD=기본동작 차단] @대상 a=포커스(전→후) 추가정보",
  ].join("\n");
}

export function startKeyboardDebugCapture() {
  const pending = new WeakMap<Event, KeyboardDebugEntry>();
  const options = { capture: true, passive: true };
  const bubbleOptions = { passive: true };

  // 캡처 단계: 앱 핸들러보다 먼저 순서와 포커스 상태를 기록한다.
  const handleCapture = (event: Event) => {
    const entry = pushEntry({
      time: now(),
      kind: event.type,
      target: describeElement(event.target as Element | null),
      activeBefore: activeElementText(),
      activeAfter: "?",
      prevented: null,
      detail: eventDetail(event),
    });
    pending.set(event, entry);
  };

  // 버블 단계: 앱 핸들러가 끝난 뒤의 포커스와 기본 동작 차단 여부를 채운다.
  const handleBubble = (event: Event) => {
    const entry = pending.get(event);
    if (!entry) return;

    entry.activeAfter = activeElementText();
    entry.prevented = event.defaultPrevented;
    schedulePublish();
  };

  // 키보드가 뜨면 visualViewport 높이가 줄어든다.
  let lastViewport = "";
  const handleViewport = () => {
    const text = viewportText();
    if (text === lastViewport) return;
    lastViewport = text;
    const active = activeElementText();
    pushEntry({
      time: now(),
      kind: "viewport",
      target: "-",
      activeBefore: active,
      activeAfter: active,
      prevented: null,
      detail: text,
    });
  };

  EVENT_TYPES.forEach((type) => {
    window.addEventListener(type, handleCapture, options);
    window.addEventListener(type, handleBubble, bubbleOptions);
  });
  window.visualViewport?.addEventListener("resize", handleViewport);
  handleViewport();

  return () => {
    EVENT_TYPES.forEach((type) => {
      window.removeEventListener(type, handleCapture, true);
      window.removeEventListener(type, handleBubble);
    });
    window.visualViewport?.removeEventListener("resize", handleViewport);
  };
}
