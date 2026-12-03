"use client";

import { ArrowDown, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState, type RefObject } from "react";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { measureRefreshPull, PULL_REFRESH_THRESHOLD, refreshPageSafely } from "@/lib/pwa/pull-refresh";

const EDITABLE = "input,textarea,select,label,[contenteditable=true]";
type Pull = { x: number; y: number; distance: number; identifier: number; target: Element; owned: boolean };
type View = { phase: string; distance: number; message: string };

export function PullToRefresh({ scrollRef, mode }: { scrollRef: RefObject<HTMLDivElement | null>; mode: "custom" | "native-safari" }) {
  const [view, setView] = useState({ phase: "idle", distance: 0, message: "" });
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const running = useRef(false);
  const discardResolverRef = useRef<((confirmed: boolean) => void) | null>(null);

  function resolveDiscardConfirm(confirmed: boolean) {
    const resolve = discardResolverRef.current;
    discardResolverRef.current = null;
    setConfirmingDiscard(false);
    resolve?.(confirmed);
  }

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const content = scroller.querySelector<HTMLElement>("[data-pull-refresh-content]");
    let pull: Pull | null = null;
    let disposed = false;
    let controller: AbortController | null = null;
    let frame = 0;
    let settle = 0;
    let suppressedClick: { target: Element; until: number } | null = null;
    const native = mode === "native-safari";
    const gestureHost = native ? document.documentElement : scroller;
    const atTop = () => (native ? window.scrollY : scroller.scrollTop) <= 1;

    function paint(next: View, animate = false) {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        if (disposed) return;
        if (content && !native && (next.distance > 0 || content.style.transform)) {
          window.clearTimeout(settle);
          content.style.transition = animate && !window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "transform 240ms cubic-bezier(.2,.8,.2,1)" : "none";
          content.style.transform = next.distance ? `translate3d(0,${next.distance}px,0)` : "translate3d(0,0,0)";
          content.style.willChange = "transform";
          if (!next.distance) settle = window.setTimeout(() => {
            content.style.transform = ""; content.style.transition = ""; content.style.willChange = "";
          }, animate ? 250 : 0);
        }
        setView(next);
      });
    }

    const modalOpen = () => Array.from(document.querySelectorAll('[role="dialog"],dialog[open],[data-app-overlay]'))
      .some((node) => !node.closest("[data-pull-refresh-confirm]") && node.getClientRects().length > 0);
    const keyboardActive = () => document.activeElement?.matches("input,textarea,select,[contenteditable=true]")
      || Boolean(window.visualViewport && window.visualViewport.scale === 1 && window.visualViewport.height < window.innerHeight * 0.75);
    function excludedTarget(target: EventTarget | null) {
      if (!(target instanceof Element) || (!native && target.closest(EDITABLE))) return true;
      for (let node: Element | null = target; node && node !== scroller; node = node.parentElement) {
        const style = getComputedStyle(node);
        if ((/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1)
          || (/(auto|scroll)/.test(style.overflowX) && node.scrollWidth > node.clientWidth + 1)) return true;
      }
      return false;
    }
    const reset = () => { pull = null; if (!running.current && !disposed) paint({ phase: "idle", distance: 0, message: "" }, true); };
    const blocked = () => modalOpen() || keyboardActive();
    const dirty = () => Boolean(scroller.querySelector('[data-pull-refresh-draft="true"]'));
    const busy = () => blocked() || Boolean(scroller.querySelector('[data-pull-refresh-busy="true"]'));
    function claim() {
      if (!pull) return;
      pull.owned = true;
      suppressedClick = { target: pull.target.closest("button,a,[role=button]") ?? pull.target, until: performance.now() + 600 };
    }
    function click(event: MouseEvent) {
      if (event.detail === 0 || !suppressedClick || performance.now() > suppressedClick.until) return;
      if (event.target instanceof Node && suppressedClick.target.contains(event.target)) {
        event.preventDefault(); event.stopImmediatePropagation(); suppressedClick = null;
      }
    }
    function start(event: TouchEvent) {
      suppressedClick = null;
      if (native) updateNativeGuard();
      if (event.touches.length !== 1) { reset(); return; }
      if (running.current || (!native && (!atTop() || blocked())) || excludedTarget(event.target)) return;
      const touch = event.touches[0];
      pull = { x: touch.clientX, y: touch.clientY, distance: 0, identifier: touch.identifier, target: event.target as Element, owned: false };
      paint({ phase: "idle", distance: 0, message: "" });
    }
    function move(event: TouchEvent) {
      if (!pull) return;
      const touch = event.touches[0];
      if (event.touches.length !== 1 || touch.identifier !== pull.identifier || (!native && (blocked() || !atTop()))) { reset(); return; }
      if (native && !atTop()) return;
      const next = measureRefreshPull(touch.clientX - pull.x, touch.clientY - pull.y);
      if (next.cancelled) { reset(); return; }
      if (native) {
        // Clean Safari tabs keep the browser gesture. Only protected top pulls
        // are cancelled; this path never issues a second fetch or reload.
        if (next.distance > 0 && (dirty() || busy() || !navigator.onLine) && event.cancelable) {
          event.preventDefault(); claim();
          paint({ phase: "error", distance: 0, message: !navigator.onLine ? "오프라인입니다. 연결 후 다시 시도해 주세요." : "입력·처리를 마친 뒤 새로고침해 주세요." });
        }
        return;
      }
      if (next.distance === 0 && pull.distance === 0) return;
      // Only a downward gesture owned by the outer top-level scroller prevents
      // the browser default. Horizontal/upward/nested gestures stay native.
      if (!event.cancelable) { reset(); return; }
      event.preventDefault(); claim();
      pull.distance = next.distance;
      paint({ phase: next.distance >= PULL_REFRESH_THRESHOLD ? "ready" : "pulling", distance: next.distance, message: next.distance >= PULL_REFRESH_THRESHOLD ? "놓으면 새로고침합니다" : "아래로 당겨 새로고침" });
    }
    async function refresh() {
      if (running.current) return;
      running.current = true;
      paint({ phase: "loading", distance: PULL_REFRESH_THRESHOLD, message: "새로고침 중…" }, true);
      controller = new AbortController();
      const timeout = window.setTimeout(() => controller?.abort(), 10_000);
      const outcome = await refreshPageSafely({
        online: () => navigator.onLine && !disposed,
        busy,
        dirty,
        confirmDiscard: () => new Promise<boolean>((resolve) => {
          if (disposed) {
            resolve(false);
            return;
          }
          discardResolverRef.current = resolve;
          setConfirmingDiscard(true);
        }),
        probe: async () => {
          const response = await fetch(window.location.href, { cache: "no-store", credentials: "same-origin", redirect: "error", signal: controller!.signal });
          const ok = response.ok && (response.headers.get("content-type") ?? "").includes("text/html");
          await response.body?.cancel();
          return ok;
        },
        reload: () => window.location.reload(),
      });
      window.clearTimeout(timeout);
      if (disposed || outcome === "reloading") return;
      running.current = false;
      const message = outcome === "offline" ? "오프라인입니다. 연결 후 다시 당겨주세요."
        : outcome === "busy" ? "입력·처리가 끝난 뒤 다시 당겨주세요."
          : outcome === "cancelled" ? "새로고침을 취소하고 입력을 유지했습니다."
            : "새로고침하지 못했습니다. 연결·로그인 상태를 확인하고 다시 당겨주세요.";
      paint({ phase: "error", distance: 0, message }, true);
    }
    function end(event: TouchEvent) {
      if (event.touches.length !== 0) { reset(); return; }
      if (pull?.owned && suppressedClick) suppressedClick.until = performance.now() + 600;
      if (native) { pull = null; return; }
      const ready = Boolean(pull && pull.distance >= PULL_REFRESH_THRESHOLD);
      pull = null;
      if (ready && !blocked()) void refresh(); else reset();
    }
    // Capture precedes delegated click handlers. Ordinary taps remain intact.
    gestureHost.addEventListener("click", click, true);
    gestureHost.addEventListener("touchstart", start, { passive: true, capture: true });
    if (!native) gestureHost.addEventListener("touchmove", move, { passive: false, capture: true });
    gestureHost.addEventListener("touchend", end);
    gestureHost.addEventListener("touchcancel", reset);
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (dirty() || busy()) { event.preventDefault(); event.returnValue = ""; }
    };
    // A supplementary guard for Safari's own refresh. Mobile browsers may omit
    // beforeunload, so gesture protection does not rely on this event alone.
    let unloadProtected = false;
    let moveProtected = false;
    const updateNativeGuard = () => {
      const protect = dirty() || busy();
      if (protect !== unloadProtected) {
        unloadProtected = protect;
        if (protect) window.addEventListener("beforeunload", beforeUnload);
        else window.removeEventListener("beforeunload", beforeUnload);
      }
      const guardMove = protect || !navigator.onLine;
      if (guardMove !== moveProtected) {
        moveProtected = guardMove;
        if (guardMove) gestureHost.addEventListener("touchmove", move, { passive: false, capture: true });
        else gestureHost.removeEventListener("touchmove", move, true);
      }
    };
    const observer = native ? new MutationObserver(updateNativeGuard) : null;
    if (observer) {
      observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-pull-refresh-draft", "data-pull-refresh-busy", "style", "hidden"] });
      document.addEventListener("focusin", updateNativeGuard); document.addEventListener("focusout", updateNativeGuard);
      window.addEventListener("online", updateNativeGuard); window.addEventListener("offline", updateNativeGuard);
      updateNativeGuard();
    }
    return () => {
      disposed = true; controller?.abort(); running.current = false;
      if (discardResolverRef.current) {
        const resolve = discardResolverRef.current;
        discardResolverRef.current = null;
        resolve(false);
      }
      window.cancelAnimationFrame(frame); window.clearTimeout(settle);
      if (content) { content.style.transform = ""; content.style.transition = ""; content.style.willChange = ""; }
      gestureHost.removeEventListener("click", click, true);
      gestureHost.removeEventListener("touchstart", start, true); gestureHost.removeEventListener("touchmove", move, true);
      gestureHost.removeEventListener("touchend", end); gestureHost.removeEventListener("touchcancel", reset);
      window.removeEventListener("beforeunload", beforeUnload);
      observer?.disconnect();
      document.removeEventListener("focusin", updateNativeGuard); document.removeEventListener("focusout", updateNativeGuard);
      window.removeEventListener("online", updateNativeGuard); window.removeEventListener("offline", updateNativeGuard);
    };
  }, [scrollRef, mode]);

  return (
    <>
      <div data-pull-refresh-state={view.phase} role="status" aria-live="polite" aria-atomic="true"
        className="pointer-events-none absolute inset-x-3 top-[env(safe-area-inset-top)] z-40 flex justify-center transition-[opacity,transform] duration-200 motion-reduce:transition-none"
        style={{ opacity: view.phase === "idle" ? 0 : 1, transform: `translateY(${view.phase === "error" ? 8 : Math.max(0, view.distance / 2 - 16)}px)` }}>
        <div className="flex min-h-11 items-center gap-2 rounded-full bg-[var(--surface-elevated)] px-4 py-2 text-xs font-semibold text-[var(--foreground)] shadow-md ring-1 ring-[var(--border)]">
          {view.phase === "loading" ? <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <ArrowDown aria-hidden="true" className="h-4 w-4 transition-transform motion-reduce:transition-none" style={{ transform: `rotate(${view.phase === "ready" ? 180 : Math.min(160, view.distance * 2)}deg)` }} />}
          <span>{view.message}</span>
        </div>
      </div>

      {confirmingDiscard ? (
        <div data-pull-refresh-confirm className="contents">
          <ConfirmDialog
            title="저장하지 않은 입력이 있습니다"
            description="새로고침하면 이 화면 또는 다른 탭에 저장하지 않은 입력이 사라집니다. 취소하면 입력을 유지합니다."
            details={[
              ["동작", "화면 새로고침"],
              ["영향", "저장하지 않은 입력 삭제"],
            ]}
            confirmLabel="새로고침"
            onCancel={() => resolveDiscardConfirm(false)}
            onConfirm={() => resolveDiscardConfirm(true)}
          />
        </div>
      ) : null}
    </>
  );
}
