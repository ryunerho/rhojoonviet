"use client";

import { Copy, X } from "lucide-react";
import { useId, useRef } from "react";

import { isDecimalCaretToken, preserveFormattedNumberCaret } from "@/lib/input/caret";

const DOUBLE_TAP_MS = 350;
const TAP_MOVE_PX = 10;

type TouchPoint = { x: number; y: number; time: number; value: string };

type CalculatorAmountInputProps = {
  value: string;
  readOnly: boolean;
  label: string;
  inputMode?: "numeric" | "decimal";
  onChange: (value: string) => void;
  onCopy: (value: string) => void;
  /** 입력 중인 칸에 × 버튼을 보여 준다(Task 79). 누르면 연결된 금액을 모두 지운다. */
  onClear?: () => void;
};

export function CalculatorAmountInput({
  value,
  readOnly,
  label,
  inputMode = "numeric",
  onChange,
  onCopy,
  onClear,
}: CalculatorAmountInputProps) {
  const copyHintId = useId();
  const touchStart = useRef<TouchPoint | null>(null);
  const previousTap = useRef<TouchPoint | null>(null);
  const lastTouchTime = useRef(-Infinity);
  const inputRef = useRef<HTMLInputElement>(null);
  const canCopy = readOnly && value !== "";
  const canClear = Boolean(onClear) && !readOnly && value !== "";

  function cancelTap() {
    touchStart.current = null;
    previousTap.current = null;
  }

  return (
    <div className="relative">
      <input
        ref={inputRef}
        inputMode={readOnly ? "none" : inputMode}
        value={value}
        readOnly={readOnly}
        onChange={(event) => {
          if (readOnly) return;
          cancelTap();
          preserveFormattedNumberCaret(
            event.currentTarget,
            inputMode === "decimal" ? isDecimalCaretToken : undefined,
          );
          onChange(event.currentTarget.value);
        }}
        onDoubleClick={(event) => {
          if (!canCopy || Date.now() - lastTouchTime.current < 700) return;
          event.preventDefault();
          onCopy(value);
        }}
        onTouchStart={(event) => {
          lastTouchTime.current = Date.now();
          if (!canCopy || event.touches.length !== 1) {
            cancelTap();
            return;
          }
          const touch = event.touches[0];
          touchStart.current = {
            x: touch.clientX, y: touch.clientY, time: Date.now(), value,
          };
        }}
        onTouchMove={(event) => {
          const start = touchStart.current;
          const touch = event.touches[0];
          if (!start || event.touches.length !== 1
            || Math.hypot(touch.clientX - start.x, touch.clientY - start.y) >= TAP_MOVE_PX) {
            cancelTap();
          }
        }}
        onTouchCancel={cancelTap}
        onTouchEnd={(event) => {
          const now = Date.now();
          lastTouchTime.current = now;
          const start = touchStart.current;
          const touch = event.changedTouches[0];
          touchStart.current = null;
          if (!canCopy || !start || !touch || event.touches.length !== 0
            || start.value !== value || now - start.time > DOUBLE_TAP_MS
            || Math.hypot(touch.clientX - start.x, touch.clientY - start.y) >= TAP_MOVE_PX) {
            cancelTap();
            return;
          }

          const previous = previousTap.current;
          if (previous && previous.value === value && now - previous.time <= DOUBLE_TAP_MS
            && Math.hypot(touch.clientX - previous.x, touch.clientY - previous.y) < TAP_MOVE_PX * 2) {
            previousTap.current = null;
            // Invoke within the touch gesture so mobile clipboard permission stays active.
            onCopy(value);
          } else {
            previousTap.current = { x: touch.clientX, y: touch.clientY, time: now, value };
          }
        }}
        onBlur={cancelTap}
        className={`h-11 w-full min-w-0 appearance-none rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2 ${canClear ? "pr-10" : ""} ${canCopy ? "pr-11" : ""} text-sm font-semibold tabular-nums text-[var(--foreground)] placeholder:text-[var(--text-muted)] outline-none transition focus:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] read-only:cursor-copy read-only:touch-manipulation read-only:border-[var(--border)] read-only:bg-[var(--surface-subtle)] read-only:text-[var(--text-secondary)]`}
        placeholder="0"
        aria-label={label}
        aria-describedby={canCopy ? copyHintId : undefined}
        title={canCopy ? "복사 버튼 또는 더블클릭·더블탭으로 금액 복사" : undefined}
      />
      {canCopy && (
        <button
          type="button"
          data-calculator-copy
          aria-label={`${label} 복사`}
          onClick={() => onCopy(value)}
          className="absolute inset-y-0 right-0 grid h-11 w-11 place-items-center rounded-md text-[var(--accent-strong)] transition hover:bg-[var(--accent-soft)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <Copy aria-hidden="true" className="h-4 w-4" />
        </button>
      )}
      {canClear && (
        <button
          type="button"
          data-calculator-clear
          aria-label="금액 지우기"
          // 칸의 포커스를 빼앗지 않아 키보드가 닫히지 않는다. 지운 뒤 바로 다시 입력할 수 있다.
          onPointerDown={(event) => event.preventDefault()}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            onClear?.();
            inputRef.current?.focus();
          }}
          className="absolute inset-y-0 right-0 grid w-10 place-items-center h-11 rounded-md text-[var(--text-muted)] hover:text-[var(--foreground)] active:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      )}
      <span id={copyHintId} className="sr-only">복사 버튼, 더블클릭 또는 더블탭으로 금액을 복사할 수 있습니다.</span>
    </div>
  );
}
