import type { KeyboardEvent } from "react";

export function focusMemoOnTab(
  event: KeyboardEvent<HTMLInputElement>,
  memo: HTMLTextAreaElement | null,
) {
  if (event.key !== "Tab" || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey
    || event.defaultPrevented || !memo) {
    return;
  }

  event.preventDefault();
  memo.focus();
}
