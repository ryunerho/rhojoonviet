import type { CSSProperties, InputHTMLAttributes, Ref } from "react";

// 날짜 칸 (Task 51). iOS 기본 날짜 칸은 기기 언어에 따라 "Nov 3, 2026"처럼 보인다.
// 기본 선택기(iOS 휠)는 그대로 쓰고, 기본 칸의 글자만 투명하게 한 뒤 같은 자리에 yyyy-mm-dd를 겹쳐 보여준다.
// 값은 브라우저가 언제나 yyyy-mm-dd로 주므로 그대로 표시한다.

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export const DATE_INPUT_PLACEHOLDER = "yyyy-mm-dd";

type DateInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value"> & {
  value: string;
  inputRef?: Ref<HTMLInputElement>;
};

// 기본 칸의 글자(값·세그먼트)를 숨긴다. 선택기 아이콘·테두리·포커스 표시는 그대로 둔다.
const HIDDEN_TEXT_STYLE: CSSProperties = {
  color: "transparent",
  WebkitTextFillColor: "transparent",
};

// 겹친 글자 상자는 칸과 같은 class를 받아 같은 여백·글자 크기로 맞춘다. 테두리·배경은 칸의 것만 보이게 지운다.
const OVERLAY_BOX_STYLE: CSSProperties = {
  background: "transparent",
  borderColor: "transparent",
  boxShadow: "none",
};

export function formatDateInputDisplay(value: string) {
  return ISO_DATE.test(value) ? value : DATE_INPUT_PLACEHOLDER;
}

export function DateInput({ className = "", disabled, inputRef, style, value, ...props }: DateInputProps) {
  const filled = ISO_DATE.test(value);

  return (
    <span className="relative block w-full min-w-0">
      <input
        {...props}
        ref={inputRef}
        type="date"
        value={value}
        disabled={disabled}
        className={className}
        style={{ ...style, ...HIDDEN_TEXT_STYLE }}
      />
      <span
        aria-hidden="true"
        data-date-input-display
        className={`${className} pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-nowrap`}
        style={{
          ...OVERLAY_BOX_STYLE,
          color: !filled ? "#94a3b8" : disabled ? "#64748b" : "#020617",
        }}
      >
        {formatDateInputDisplay(value)}
      </span>
    </span>
  );
}
