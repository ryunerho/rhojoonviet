"use client";

import { X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type Ref } from "react";

import { keepFocusedFieldVisible } from "@/components/ui/use-keep-focused-field-visible";
import { shouldSubmitMemoOnEnter } from "@/lib/input/memo-submit";
import {
  filterMemoSuggestions,
  findMemoHighlightRange,
  type MemoSuggestion,
} from "@/lib/transactions/memo-autocomplete";
import { MEMO_MAX_LENGTH } from "@/types/transactions";

type MemoFieldProps = {
  value: string;
  onChange: (value: string) => void;
  /** Enter 제출을 막아야 할 때(저장·삭제 중) true. */
  submitBlocked: boolean;
  placeholder?: string;
  textareaRef?: Ref<HTMLTextAreaElement>;
  /** 자동완성 후보 목록. 생략하면 일반 메모 입력칸으로 동작한다. */
  suggestions?: MemoSuggestion[];
  /** 자동완성 후보를 선택했을 때 호출된다(대표 카테고리 자동 지정 등). */
  onSelectSuggestion?: (suggestion: MemoSuggestion) => void;
};

const EMPTY_SUGGESTIONS: MemoSuggestion[] = [];

function findScrollParent(element: HTMLElement | null): HTMLElement | null {
  let parent = element?.parentElement ?? null;

  while (parent) {
    if (typeof window !== "undefined") {
      const overflowY = window.getComputedStyle(parent).overflowY;
      if (overflowY === "auto" || overflowY === "scroll") {
        return parent;
      }
    }
    parent = parent.parentElement;
  }

  return null;
}

export function MemoField({
  value,
  onChange,
  submitBlocked,
  placeholder,
  textareaRef,
  suggestions = EMPTY_SUGGESTIONS,
  onSelectSuggestion,
}: MemoFieldProps) {
  const counterId = useId();
  const textareaId = useId();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const optionPointerDownRef = useRef(false);
  const optionReleaseTimerRef = useRef<number | null>(null);
  const [focused, setFocused] = useState(false);
  const [dismissedValue, setDismissedValue] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);

  // maxLength와 같은 기준(UTF-16 길이)으로 센다.
  const length = value.length;

  const matchedSuggestions = useMemo(
    () => filterMemoSuggestions(suggestions, value),
    [suggestions, value],
  );

  const isOpen = focused && !submitBlocked && dismissedValue !== value && matchedSuggestions.length > 0;
  const safeActiveIndex = isOpen && activeIndex >= 0 && activeIndex < matchedSuggestions.length ? activeIndex : -1;
  const activeOptionId = safeActiveIndex >= 0 ? `${listboxId}-option-${safeActiveIndex}` : undefined;

  const isOpenRef = useRef(isOpen);
  const valueRef = useRef(value);
  useEffect(() => {
    isOpenRef.current = isOpen;
    valueRef.current = value;
  }, [isOpen, value]);

  // dialog 네이티브 keydown 리스너(useModalDialogFocus)보다 먼저 Escape를 가로채 추천 목록만 닫는다.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const handleNativeKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isOpenRef.current) {
        event.preventDefault();
        event.stopPropagation();
        setDismissedValue(valueRef.current);
        setActiveIndex(-1);
      }
    };

    container.addEventListener("keydown", handleNativeKeyDown);
    return () => container.removeEventListener("keydown", handleNativeKeyDown);
  }, []);

  // 추천 목록이 열리면 시트 스크롤 영역 안에서 목록 하단이 잘리지 않게 맞춘다.
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const container = containerRef.current;
    const scrollParent = findScrollParent(container);
    if (container && scrollParent) {
      keepFocusedFieldVisible(scrollParent, container);
    }
  }, [isOpen, matchedSuggestions.length]);

  useEffect(() => {
    return () => {
      if (optionReleaseTimerRef.current !== null) {
        window.clearTimeout(optionReleaseTimerRef.current);
      }
    };
  }, []);

  function clearOptionReleaseTimer() {
    if (optionReleaseTimerRef.current !== null) {
      window.clearTimeout(optionReleaseTimerRef.current);
      optionReleaseTimerRef.current = null;
    }
  }

  function beginOptionPointer() {
    clearOptionReleaseTimer();
    optionPointerDownRef.current = true;
  }

  function releaseOptionPointerSoon() {
    clearOptionReleaseTimer();
    optionReleaseTimerRef.current = window.setTimeout(() => {
      optionPointerDownRef.current = false;
      optionReleaseTimerRef.current = null;
    }, 500);
  }

  function selectSuggestion(suggestion: MemoSuggestion) {
    clearOptionReleaseTimer();
    optionPointerDownRef.current = false;
    setDismissedValue(suggestion.memo);
    setActiveIndex(-1);
    onChange(suggestion.memo);
    onSelectSuggestion?.(suggestion);
    containerRef.current?.querySelector("textarea")?.focus();
  }

  return (
    <div
      ref={containerRef}
      className="block w-full min-w-0"
      onBlur={(event) => {
        if (optionPointerDownRef.current) {
          return;
        }
        const nextTarget = event.relatedTarget;
        if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) {
          setFocused(false);
          setActiveIndex(-1);
        }
      }}
    >
      <span className="mb-1 flex items-baseline justify-between">
        <label htmlFor={textareaId} className="text-xs font-semibold text-[var(--text-secondary)]">메모</label>
        <span id={counterId} className={`text-xs tabular-nums ${length >= MEMO_MAX_LENGTH ? "font-semibold text-[var(--danger-fg)]" : "text-[var(--text-muted)]"}`}>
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
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={isOpen ? listboxId : undefined}
          aria-activedescendant={activeOptionId}
          aria-describedby={counterId}
          onFocus={() => setFocused(true)}
          onChange={(event) => {
            setDismissedValue(null);
            setActiveIndex(-1);
            onChange(event.target.value);
          }}
          onKeyDown={(event) => {
            const composing = event.nativeEvent?.isComposing || event.keyCode === 229;

            if (!composing && event.key === "ArrowDown" && !submitBlocked && matchedSuggestions.length > 0) {
              event.preventDefault();
              if (!isOpen) {
                setFocused(true);
                setDismissedValue(null);
                setActiveIndex(0);
              } else {
                setActiveIndex((current) => (current + 1) % matchedSuggestions.length);
              }
              return;
            }

            if (!composing && event.key === "ArrowUp" && isOpen) {
              event.preventDefault();
              setActiveIndex((current) => (current <= 0 ? matchedSuggestions.length - 1 : current - 1));
              return;
            }

            if (!composing && event.key === "Escape" && isOpen) {
              event.preventDefault();
              event.stopPropagation();
              setDismissedValue(value);
              setActiveIndex(-1);
              return;
            }

            if (!shouldSubmitMemoOnEnter({
              key: event.key,
              shiftKey: event.shiftKey,
              isComposing: Boolean(event.nativeEvent?.isComposing),
              keyCode: event.keyCode,
            })) {
              return;
            }

            event.preventDefault();

            if (safeActiveIndex >= 0) {
              selectSuggestion(matchedSuggestions[safeActiveIndex]);
              return;
            }

            if (!submitBlocked) {
              event.currentTarget.form?.requestSubmit();
            }
          }}
          className="w-full min-w-0 resize-none appearance-none rounded-md border border-[var(--border-strong)] bg-[var(--surface)] py-2 pl-3 pr-11 text-sm text-[var(--foreground)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          placeholder={placeholder}
        />
        {value ? (
          <button
            type="button"
            aria-label="메모 지우기"
            disabled={submitBlocked}
            onClick={(event) => {
              setDismissedValue(null);
              setActiveIndex(-1);
              onChange("");
              // 지운 뒤 바로 다시 쓸 수 있게 메모칸에 포커스를 둔다.
              event.currentTarget.parentElement?.querySelector("textarea")?.focus();
            }}
            className="absolute right-0 top-0 grid h-11 w-11 place-items-center rounded-md text-[var(--text-muted)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-50"
          >
            <X size={18} aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {isOpen ? (
        <div
          id={listboxId}
          role="listbox"
          aria-label="메모 추천"
          className="mt-1.5 max-h-48 space-y-0.5 overflow-y-auto rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] p-1 shadow-sm"
          onPointerDownCapture={beginOptionPointer}
          onPointerUpCapture={releaseOptionPointerSoon}
          onPointerCancelCapture={() => { optionPointerDownRef.current = false; }}
          onTouchStartCapture={beginOptionPointer}
          onTouchEndCapture={releaseOptionPointerSoon}
          onTouchCancelCapture={() => { optionPointerDownRef.current = false; }}
        >
          {matchedSuggestions.map((item, index) => {
            const isActive = index === safeActiveIndex;
            const highlight = findMemoHighlightRange(item.memo, value);

            return (
              <button
                key={item.memo}
                id={`${listboxId}-option-${index}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={isActive}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => selectSuggestion(item)}
                className={[
                  "flex min-h-10 w-full items-center rounded px-3 py-2 text-left text-sm transition",
                  isActive ? "bg-[var(--accent-soft)] text-[var(--accent-strong)]" : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]",
                ].join(" ")}
              >
                <span className="min-w-0 break-all">
                  {highlight ? (
                    <>
                      {item.memo.slice(0, highlight.start)}
                      <strong className="font-semibold text-[var(--foreground)]">{item.memo.slice(highlight.start, highlight.end)}</strong>
                      {item.memo.slice(highlight.end)}
                    </>
                  ) : item.memo}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
