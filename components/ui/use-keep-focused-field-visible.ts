"use client";

import { useEffect, type RefObject } from "react";

// 시트의 스크롤 영역 안에서 포커스된 칸이 위·아래로 잘리지 않게 스크롤한다.
export function keepFocusedFieldVisible(body: HTMLElement, field: EventTarget | Element | null) {
  if (!(field instanceof HTMLElement) || !body.contains(field)) {
    return;
  }

  const bodyBounds = body.getBoundingClientRect();
  const fieldBounds = field.getBoundingClientRect();

  if (fieldBounds.top < bodyBounds.top || fieldBounds.height > body.clientHeight) {
    body.scrollTop += fieldBounds.top - bodyBounds.top;
  } else if (fieldBounds.bottom > bodyBounds.bottom) {
    body.scrollTop += fieldBounds.bottom - bodyBounds.bottom;
  }
}

// 키보드가 열려 스크롤 영역이 줄어들 때도 포커스된 칸을 보이게 둔다.
export function useKeepFocusedFieldVisible(bodyRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const body = bodyRef.current;

    if (!body) {
      return;
    }

    const observer = new ResizeObserver(() => keepFocusedFieldVisible(body, document.activeElement));
    observer.observe(body);

    return () => observer.disconnect();
  }, [bodyRef]);
}
