"use client";

import { X } from "lucide-react";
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
  const textareaId = useId();
  // maxLength와 같은 기준(UTF-16 길이)으로 센다.
  const length = value.length;

  return (
    <div className="block w-full min-w-0">
      <span className="mb-1 flex items-baseline justify-between">
        <label htmlFor={textareaId} className="text-xs font-semibold text-slate-600">메모</label>
        <span id={counterId} className={`text-xs tabular-nums ${length >= MEMO_MAX_LENGTH ? "font-semibold text-red-600" : "text-slate-400"}`}>
          {length}/{MEMO_MAX_LENGTH}
        </span>
      </span>
      <div className="relative">
        <textarea
          id={textareaId}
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
          className="w-full min-w-0 resize-none appearance-none rounded-md border border-slate-300 bg-white py-2 pl-3 pr-11 text-sm text-slate-950 outline-none focus:border-[var(--accent)]"
          placeholder={placeholder}
        />
        {value ? (
          <button
            type="button"
            aria-label="메모 지우기"
            disabled={submitBlocked}
            onClick={(event) => {
              onChange("");
              // 지운 뒤 바로 다시 쓸 수 있게 메모칸에 포커스를 둔다.
              event.currentTarget.parentElement?.querySelector("textarea")?.focus();
            }}
            className="absolute right-0 top-0 grid h-11 w-11 place-items-center rounded-md text-slate-400 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-50"
          >
            <X size={18} aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
