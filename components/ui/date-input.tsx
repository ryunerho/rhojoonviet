"use client";

import { CalendarDays } from "lucide-react";
import { useRef, useState, useSyncExternalStore, type FocusEvent, type InputHTMLAttributes } from "react";

import { DATE_TEXT_PLACEHOLDER, formatDateTextInput, parseDateText } from "@/lib/input/date-text";

// 날짜 칸 (Task 52). 기본 날짜 칸은 표시 형식을 정할 수 없고 기기 언어에 따라 "Nov 3, 2026"처럼 보인다.
// 보이는 칸은 언제나 실제 글자 입력칸이라 다른 입력칸과 같은 글꼴·크기(휴대폰 16px)로 yyyy-mm-dd를 보여준다.
// - 터치 기기: 칸을 누르면 지금처럼 기본 날짜 선택기(iOS 휠)가 뜬다. 투명한 기본 날짜 칸을 글자칸 위에 둔다.
// - 마우스 기기: 글자칸에 숫자를 입력한다(하이픈 자동). 오른쪽 버튼으로 기본 선택기를 연다.

type DateInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange" | "min" | "max"> & {
  value: string;
  onValueChange: (value: string) => void;
  min?: string;
  max?: string;
};

const COARSE_POINTER_QUERY = "(pointer: coarse)";

function subscribePointer(onChange: () => void) {
  const query = window.matchMedia(COARSE_POINTER_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function getCoarsePointer() {
  return window.matchMedia(COARSE_POINTER_QUERY).matches;
}

export function useCoarsePointer() {
  // 서버 렌더에서는 마우스 기기로 그린다. 화면이 붙으면 실제 기기에 맞게 바뀐다.
  return useSyncExternalStore(subscribePointer, getCoarsePointer, () => false);
}

export function DateInput(props: DateInputProps) {
  return useCoarsePointer() ? <TouchDateInput {...props} /> : <TypedDateInput {...props} />;
}

/** 터치 기기: 투명한 기본 날짜 칸이 터치·포커스를 받고, 아래 글자칸이 yyyy-mm-dd를 보여준다. */
export function TouchDateInput({ className = "", disabled, max, min, onValueChange, value, ...props }: DateInputProps) {
  return (
    <span className="relative block w-full min-w-0">
      <input
        {...props}
        type="date"
        data-date-input-native
        value={value}
        min={min}
        max={max}
        disabled={disabled}
        onChange={(event) => onValueChange(event.target.value)}
        className="peer absolute inset-0 z-10 h-full w-full appearance-none opacity-0"
      />
      <input
        type="text"
        data-date-input-display
        readOnly
        tabIndex={-1}
        aria-hidden="true"
        value={value}
        placeholder={DATE_TEXT_PLACEHOLDER}
        disabled={disabled}
        className={`${className} pointer-events-none peer-focus:border-[var(--accent)]`}
      />
    </span>
  );
}

/** 마우스 기기: 글자칸에 직접 입력하고, 달력 버튼으로 기본 선택기를 연다. */
export function TypedDateInput({ className = "", disabled, max, min, onBlur, onValueChange, value, ...props }: DateInputProps) {
  const pickerRef = useRef<HTMLInputElement>(null);
  // 입력 중인 글자. 부모 값(base)이 바뀌면(선택기로 고름 등) 버리고 부모 값을 보여준다.
  const [draft, setDraft] = useState<{ text: string; base: string } | null>(null);
  const text = draft && draft.base === value ? draft.text : value;

  function handleTextChange(nextText: string) {
    const formatted = formatDateTextInput(nextText);
    const parsed = parseDateText(formatted, min, max);

    if (parsed !== null && parsed !== value) {
      onValueChange(parsed);
    }

    setDraft({ text: formatted, base: parsed ?? value });
  }

  function handleBlur(event: FocusEvent<HTMLInputElement>) {
    // 미완성·잘못된 글자는 마지막으로 반영된 날짜로 되돌린다.
    setDraft(null);
    onBlur?.(event);
  }

  function openPicker() {
    const picker = pickerRef.current;
    if (!picker || disabled) return;

    try {
      picker.showPicker();
    } catch {
      // 선택기를 열 수 없는 브라우저는 글자 입력으로 고른다.
      picker.parentElement?.querySelector<HTMLInputElement>("[data-date-input-text]")?.focus();
    }
  }

  return (
    <span className="relative block w-full min-w-0">
      <input
        {...props}
        type="text"
        data-date-input-text
        inputMode="numeric"
        autoComplete="off"
        maxLength={10}
        value={text}
        placeholder={DATE_TEXT_PLACEHOLDER}
        disabled={disabled}
        onChange={(event) => handleTextChange(event.target.value)}
        onBlur={handleBlur}
        className={`${className} pr-10`}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label="달력에서 날짜 선택"
        disabled={disabled}
        onClick={openPicker}
        className="absolute inset-y-0 right-0 grid w-10 place-items-center text-slate-500 disabled:opacity-50"
      >
        <CalendarDays aria-hidden="true" className="h-4 w-4" />
      </button>
      <input
        ref={pickerRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        value={value}
        min={min}
        max={max}
        disabled={disabled}
        onChange={(event) => onValueChange(event.target.value)}
        className="pointer-events-none absolute inset-y-0 right-0 w-10 opacity-0"
      />
    </span>
  );
}
