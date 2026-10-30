"use client";

// Task 32 임시 진단 패널. 원인을 고친 뒤 lib/client/keyboard-debug.ts와 함께 지운다.

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { ActionButton } from "@/components/ui/action-button";
import {
  clearKeyboardDebugEntries,
  formatKeyboardDebugEntries,
  getKeyboardDebugHeader,
  getKeyboardDebugServerSnapshot,
  getKeyboardDebugSnapshot,
  initKeyboardDebugFromLocation,
  setKeyboardDebugEnabled,
  startKeyboardDebugCapture,
  subscribeKeyboardDebug,
} from "@/lib/client/keyboard-debug";

function useKeyboardDebugSnapshot() {
  return useSyncExternalStore(subscribeKeyboardDebug, getKeyboardDebugSnapshot, getKeyboardDebugServerSnapshot);
}

export function KeyboardDebugPanel() {
  const { enabled, entries } = useKeyboardDebugSnapshot();
  const [collapsed, setCollapsed] = useState(false);
  const [copyState, setCopyState] = useState("");
  const logRef = useRef<HTMLPreElement>(null);
  const text = formatKeyboardDebugEntries(entries);

  useEffect(() => {
    initKeyboardDebugFromLocation();
  }, []);

  useEffect(() => {
    if (!enabled) return;
    return startKeyboardDebugCapture();
  }, [enabled]);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [text, collapsed]);

  if (!enabled) {
    return null;
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(`${getKeyboardDebugHeader()}\n\n${text}`);
      setCopyState("복사됨");
    } catch {
      setCopyState("복사 실패: 화면을 캡처해 주세요");
    }
  }

  const buttonClass = "rounded bg-white/15 px-2 py-1 text-[11px] font-semibold";

  return (
    <div
      data-keyboard-debug
      className="fixed inset-x-0 top-0 z-[60] mx-auto max-w-[430px] bg-slate-950/90 px-2 pb-1 pt-[calc(0.25rem+env(safe-area-inset-top))] text-white"
    >
      <div className="flex items-center gap-1">
        <span className="mr-auto text-[11px] font-semibold">키보드 진단 {entries.length}</span>
        {copyState && <span className="text-[10px] text-emerald-300">{copyState}</span>}
        <button type="button" className={buttonClass} onClick={() => setCollapsed((value) => !value)}>
          {collapsed ? "펼치기" : "접기"}
        </button>
        <button type="button" className={buttonClass} onClick={handleCopy}>복사</button>
        <button
          type="button"
          className={buttonClass}
          onClick={() => {
            setCopyState("");
            clearKeyboardDebugEntries();
          }}
        >
          지우기
        </button>
        <button type="button" className={buttonClass} onClick={() => setKeyboardDebugEnabled(false)}>끄기</button>
      </div>
      {!collapsed && (
        <pre
          ref={logRef}
          className="mt-1 max-h-[28vh] overflow-y-auto whitespace-pre-wrap break-all font-mono text-[10px] leading-[14px]"
        >
          {text || "기록 없음. 달력 날짜를 두 번 탭하거나 길게 눌러 보세요."}
        </pre>
      )}
    </div>
  );
}

export function KeyboardDebugToggle() {
  const { enabled } = useKeyboardDebugSnapshot();

  return (
    <section className="space-y-3 border-t border-slate-100 pt-4">
      <div>
        <p className="font-semibold text-slate-950">키보드 진단 (임시)</p>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          소비 입력 키보드 문제의 원인을 찾기 위한 기록을 화면 위에 표시합니다. 가계부 데이터는 기록하지 않으며, 문제를 고친 뒤 이 항목은 지웁니다.
        </p>
      </div>
      <ActionButton size="md" variant="muted" onClick={() => setKeyboardDebugEnabled(!enabled)}>
        {enabled ? "진단 끄기" : "진단 켜기"}
      </ActionButton>
    </section>
  );
}
