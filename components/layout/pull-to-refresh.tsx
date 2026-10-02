"use client";

import { ArrowDown, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState, type RefObject } from "react";

import { measureRefreshPull, PULL_REFRESH_THRESHOLD, refreshPageSafely } from "@/lib/pwa/pull-refresh";

const INTERACTIVE = "input,textarea,select,button,a,label,[role=button],[contenteditable=true]";
type Pull = { x: number; y: number; distance: number; identifier: number };

export function PullToRefresh({ scrollRef }: { scrollRef: RefObject<HTMLDivElement | null> }) {
  const [view, setView] = useState({ phase: "idle", distance: 0, message: "" });
  const running = useRef(false);

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    let pull: Pull | null = null;
    let disposed = false;
    let controller: AbortController | null = null;

    const modalOpen = () => Array.from(document.querySelectorAll('[role="dialog"],dialog[open]')).some((node) => node.getClientRects().length > 0);
    const keyboardActive = () => document.activeElement?.matches("input,textarea,select,[contenteditable=true]")
      || Boolean(window.visualViewport && window.visualViewport.scale === 1 && window.visualViewport.height < window.innerHeight * 0.75);
    function excludedTarget(target: EventTarget | null) {
      if (!(target instanceof Element) || target.closest(INTERACTIVE)) return true;
      for (let node: Element | null = target; node && node !== scroller; node = node.parentElement) {
        const style = getComputedStyle(node);
        if ((/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1)
          || (/(auto|scroll)/.test(style.overflowX) && node.scrollWidth > node.clientWidth + 1)) return true;
      }
      return false;
    }
    const reset = () => { pull = null; if (!running.current && !disposed) setView({ phase: "idle", distance: 0, message: "" }); };
    const blocked = () => modalOpen() || keyboardActive();
    function start(event: TouchEvent) {
      if (event.touches.length !== 1) { reset(); return; }
      if (running.current || scroller!.scrollTop > 1 || blocked() || excludedTarget(event.target)) return;
      const touch = event.touches[0];
      pull = { x: touch.clientX, y: touch.clientY, distance: 0, identifier: touch.identifier };
      setView({ phase: "idle", distance: 0, message: "" });
    }
    function move(event: TouchEvent) {
      if (!pull) return;
      const touch = event.touches[0];
      if (event.touches.length !== 1 || touch.identifier !== pull.identifier || blocked() || scroller!.scrollTop > 1) { reset(); return; }
      const next = measureRefreshPull(touch.clientX - pull.x, touch.clientY - pull.y);
      if (next.cancelled) { reset(); return; }
      if (next.distance === 0 && pull.distance === 0) return;
      // Only a downward gesture owned by the outer top-level scroller prevents
      // the browser default. Horizontal/upward/nested gestures stay native.
      if (!event.cancelable) { reset(); return; }
      event.preventDefault();
      pull.distance = next.distance;
      setView({ phase: next.distance >= PULL_REFRESH_THRESHOLD ? "ready" : "pulling", distance: next.distance, message: next.distance >= PULL_REFRESH_THRESHOLD ? "놓으면 새로고침합니다" : "아래로 당겨 새로고침" });
    }
    async function refresh() {
      if (running.current) return;
      running.current = true;
      setView({ phase: "loading", distance: PULL_REFRESH_THRESHOLD, message: "새로고침 중…" });
      controller = new AbortController();
      const timeout = window.setTimeout(() => controller?.abort(), 10_000);
      const outcome = await refreshPageSafely({
        online: () => navigator.onLine && !disposed,
        busy: () => blocked() || Boolean(scroller!.querySelector('[data-pull-refresh-busy="true"]')),
        dirty: () => Boolean(scroller!.querySelector('[data-pull-refresh-draft="true"]')),
        confirmDiscard: () => window.confirm("이 화면 또는 다른 탭에 저장하지 않은 입력이 있습니다. 새로고침하면 입력이 사라집니다. 계속할까요? 취소하면 입력을 유지합니다."),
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
      setView({ phase: "error", distance: 0, message });
    }
    function end(event: TouchEvent) {
      if (event.touches.length !== 0) { reset(); return; }
      const ready = Boolean(pull && pull.distance >= PULL_REFRESH_THRESHOLD);
      pull = null;
      if (ready && !blocked()) void refresh(); else reset();
    }
    scroller.addEventListener("touchstart", start, { passive: true });
    scroller.addEventListener("touchmove", move, { passive: false });
    scroller.addEventListener("touchend", end);
    scroller.addEventListener("touchcancel", reset);
    return () => {
      disposed = true; controller?.abort(); running.current = false;
      scroller.removeEventListener("touchstart", start); scroller.removeEventListener("touchmove", move);
      scroller.removeEventListener("touchend", end); scroller.removeEventListener("touchcancel", reset);
    };
  }, [scrollRef]);

  return (
    <div data-pull-refresh-state={view.phase} role="status" aria-live="polite" aria-atomic="true"
      className="pointer-events-none absolute inset-x-3 top-[calc(0.5rem+env(safe-area-inset-top))] z-40 flex justify-center"
      style={{ opacity: view.phase === "idle" ? 0 : 1 }}>
      <div className="flex min-h-11 items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-slate-800 shadow-md ring-1 ring-slate-200">
        {view.phase === "loading" ? <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <ArrowDown aria-hidden="true" className="h-4 w-4" style={{ transform: `rotate(${view.phase === "ready" ? 180 : 0}deg)` }} />}
        <span>{view.message}</span>
      </div>
    </div>
  );
}
