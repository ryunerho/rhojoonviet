"use client";

import { useEffect, useState, type CSSProperties } from "react";

// iPhone은 키보드가 열려도 화면(레이아웃) 높이를 줄이지 않고 그 위를 키보드로 덮는다.
// 화면 아래에 붙은 시트가 키보드 뒤로 숨지 않게, 키보드가 열려 있는 동안 오버레이를 실제로 보이는 영역에 맞춘다.
// 브라우저 주소창이 접히고 펴지는 차이(수십 px)는 키보드로 보지 않는다.
const KEYBOARD_MIN_HEIGHT = 120;

export type KeyboardViewport = {
  keyboardOpen: boolean;
  // 오버레이(`absolute inset-0` 또는 Safari 탭의 `fixed`)에 그대로 넣는 위치 값. 키보드가 없으면 undefined.
  overlayStyle: CSSProperties | undefined;
};

type VisibleArea = { top: number; height: number } | null;

function readVisibleArea(): VisibleArea {
  const viewport = window.visualViewport;
  if (!viewport) return null;
  // 손가락으로 확대한 상태는 키보드가 아니다.
  if (Math.abs(viewport.scale - 1) > 0.01) return null;

  const layoutHeight = document.documentElement.clientHeight;
  const covered = layoutHeight - (viewport.offsetTop + viewport.height);
  if (covered < KEYBOARD_MIN_HEIGHT) return null;

  return { top: Math.round(viewport.offsetTop), height: Math.round(viewport.height) };
}

export function useKeyboardViewport(): KeyboardViewport {
  const [area, setArea] = useState<VisibleArea>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;

    let frame = 0;
    const update = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const next = readVisibleArea();
        setArea((current) => (
          current?.top === next?.top && current?.height === next?.height ? current : next
        ));
      });
    };

    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);

    return () => {
      window.cancelAnimationFrame(frame);
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);

  return {
    keyboardOpen: area !== null,
    overlayStyle: area ? { top: area.top, height: area.height, bottom: "auto" } : undefined,
  };
}
