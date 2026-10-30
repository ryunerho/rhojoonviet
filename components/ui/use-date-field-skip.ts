"use client";

import { useRef, type FocusEvent, type RefObject } from "react";

// 손가락으로 날짜 칸을 누른 뒤 포커스가 들어오기까지의 여유 시간.
const POINTER_FOCUS_WINDOW_MS = 1000;

// iPhone 키보드 위 ∨·∧(다음/이전 칸) 버튼은 Tab 키 없이 날짜 칸에 바로 포커스를 준다.
// 손가락으로 누르지 않았는데 날짜 칸에 포커스가 오면, 메모에서 왔으면 금액 칸으로, 그 밖에는 메모 칸으로 넘긴다.
// 포커스 처리 안에서 바로 넘기므로 iPhone이 날짜 선택기 대신 넘겨받은 칸의 키보드를 띄운다.
// 날짜 칸을 순차 이동에서 빼면(tabIndex=-1) iPhone은 ∨를 켜 두고도 이동하지 못한다.
export function useDateFieldSkip(
  amountRef: RefObject<HTMLInputElement | null>,
  memoRef: RefObject<HTMLTextAreaElement | null>,
) {
  const pointerAtRef = useRef(0);

  return {
    onPointerDown() {
      pointerAtRef.current = Date.now();
    },
    onFocus(event: FocusEvent<HTMLInputElement>) {
      if (Date.now() - pointerAtRef.current < POINTER_FOCUS_WINDOW_MS) return;

      const from = event.relatedTarget;
      const amount = amountRef.current;
      const memo = memoRef.current;

      if (from !== null && from === memo) {
        amount?.focus({ preventScroll: true });
      } else if (from === null || from === amount) {
        memo?.focus({ preventScroll: true });
      }
    },
  };
}
