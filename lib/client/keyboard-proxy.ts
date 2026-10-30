// iOS Safari/PWA는 사용자 탭 처리 안에서 동기로 호출한 focus()에만 키보드를 띄운다.
// 시트가 탭보다 늦게 열리면 탭 순간 보이지 않는 임시 입력칸에 포커스를 줘 키보드를 먼저 띄우고,
// 시트가 열리면 실제 입력칸으로 포커스를 넘긴 뒤 임시 입력칸을 지운다.
// 키보드가 떠 있는 동안의 포커스 이동은 iOS가 허용하므로 키보드가 유지된다.

import { markKeyboardDebug } from "@/lib/client/keyboard-debug";

const PROXY_STYLE = [
  "position:fixed",
  "top:0",
  "left:0",
  "width:1px",
  "height:1px",
  "padding:0",
  "border:0",
  "opacity:0",
  // 16px 미만이면 iOS가 포커스 시 화면을 확대한다.
  "font-size:16px",
  "pointer-events:none",
].join(";");

let proxy: HTMLInputElement | null = null;

export function primeKeyboardProxy(inputMode: "decimal" | "numeric" | "text" = "decimal") {
  releaseKeyboardProxy();

  const input = document.createElement("input");
  input.setAttribute("aria-hidden", "true");
  input.setAttribute("inputmode", inputMode);
  input.tabIndex = -1;
  input.style.cssText = PROXY_STYLE;
  document.body.appendChild(input);
  input.focus({ preventScroll: true });
  proxy = input;
  markKeyboardDebug("focus proxy");
}

export function releaseKeyboardProxy() {
  const current = proxy;
  proxy = null;
  current?.remove();
  if (current) markKeyboardDebug("remove proxy");
}

export function isKeyboardProxy(element: Element | null) {
  return element !== null && element === proxy;
}
