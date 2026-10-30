"use client";

import { useEffect, useRef } from "react";

import { markKeyboardDebug } from "@/lib/client/keyboard-debug";
import { isKeyboardProxy, releaseKeyboardProxy } from "@/lib/client/keyboard-proxy";

type UseModalDialogFocusOptions = {
  // false면 열릴 때 initialFocusRef에 포커스를 주지 않는다. 여는 쪽이 사용자 탭 처리 안에서 직접 준다.
  autoFocus?: boolean;
  closeDisabled?: boolean;
  onClose: () => void;
};

const FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[href]",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

export function useModalDialogFocus<T extends HTMLElement = HTMLButtonElement>({ autoFocus = true, closeDisabled = false, onClose }: UseModalDialogFocusOptions) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const initialFocusRef = useRef<T>(null);
  // 열릴 때 한 번만 쓰는 값이다.
  const autoFocusRef = useRef(autoFocus);
  const onCloseRef = useRef(onClose);
  const closeDisabledRef = useRef(closeDisabled);

  useEffect(() => {
    onCloseRef.current = onClose;
    closeDisabledRef.current = closeDisabled;
  }, [closeDisabled, onClose]);

  useEffect(() => {
    const nativeScroll = document.querySelector('[data-refresh-mode="native-safari"]');
    const rootOverflow = document.documentElement.style.overflow;
    if (nativeScroll) document.documentElement.style.overflow = "hidden";
    const previouslyFocused = document.activeElement instanceof HTMLElement && !isKeyboardProxy(document.activeElement)
      ? document.activeElement
      : null;
    const frame = window.requestAnimationFrame(() => {
      const dialogElement = dialogRef.current;
      // 여는 쪽이 이미 대화상자 안에 포커스를 줬으면 다시 주지 않는다(iOS에서 입력 연결이 끊길 수 있다).
      const alreadyInside = dialogElement !== null && dialogElement.contains(document.activeElement);

      if (autoFocusRef.current && !alreadyInside) {
        initialFocusRef.current?.focus({ preventScroll: true });
        markKeyboardDebug("dialog focus");
      }
      // 탭 순간 키보드를 띄워 둔 임시 입력칸은 실제 입력칸으로 포커스를 넘긴 뒤 지운다.
      releaseKeyboardProxy();
    });
    const dialog = dialogRef.current;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !closeDisabledRef.current) {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== "Tab" || !dialog) {
        return;
      }

      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
        .filter((element) => element.getClientRects().length > 0);

      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    dialog?.addEventListener("keydown", handleKeyDown);

    return () => {
      if (nativeScroll) document.documentElement.style.overflow = rootOverflow;
      window.cancelAnimationFrame(frame);
      dialog?.removeEventListener("keydown", handleKeyDown);
      previouslyFocused?.focus({ preventScroll: true });
    };
  }, []);

  return { dialogRef, initialFocusRef };
}
