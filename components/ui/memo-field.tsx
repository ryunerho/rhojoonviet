"use client";

import { useId, type Ref } from "react";

import { shouldSubmitMemoOnEnter } from "@/lib/input/memo-submit";
import { MEMO_MAX_LENGTH } from "@/types/transactions";

type MemoFieldProps = {
  value: string;
  onChange: (value: string) => void;
  /** Enter 제출을 막아야 할 때(저장·삭제 중) true. */
  submitBlocked: boolean;
  placeholder?: string;
  textareaRef?: Ref<HTMLTextAreaElement>;
};

export function MemoField({ value, onChange, submitBlocked, placeholder, textareaRef }: MemoFieldProps) {
  const counterId = useId();
  // maxLength와 같은 기준(UTF-16 길이)으로 센다.
  const length = value.length;

  return (
    <label className="block w-full min-w-0">
      <span className="mb-1 flex items-baseline justify-between">
        <span className="text-xs font-semibold text-slate-600">메모</span>
        <span id={counterId} className={`text-xs tabular-nums ${length >= MEMO_MAX_LENGTH ? "font-semibold text-red-600" : "text-slate-400"}`}>
          {length}/{MEMO_MAX_LENGTH}
        </span>
      </span>
      <textarea
        ref={textareaRef}
        rows={3}
        value={value}
        maxLength={MEMO_MAX_LENGTH}
        aria-describedby={counterId}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (!shouldSubmitMemoOnEnter({
            key: event.key,
            shiftKey: event.shiftKey,
            isComposing: event.nativeEvent.isComposing,
            keyCode: event.keyCode,
          })) {
            return;
          }

          event.preventDefault();

          if (!submitBlocked) {
            event.currentTarget.form?.requestSubmit();
          }
        }}
        className="w-full min-w-0 resize-none appearance-none rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 outline-none focus:border-[var(--accent)]"
        placeholder={placeholder}
      />
    </label>
  );
}
