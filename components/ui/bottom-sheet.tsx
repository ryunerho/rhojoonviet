"use client";

import { X } from "lucide-react";
import { useRef, useState, type PointerEvent, type ReactNode, type Ref, type RefObject, type SyntheticEvent } from "react";

import { useKeyboardViewport } from "@/components/ui/use-keyboard-viewport";
import { measureSheetSwipeDrag, resolveSheetSwipeDismiss } from "@/lib/ui/bottom-sheet-swipe";

type BottomSheetProps = {
  // 포커스 가두기(useModalDialogFocus)는 각 화면이 정하고, ref만 받아서 대화상자에 붙인다.
  dialogRef: Ref<HTMLDivElement>;
  closeButtonRef?: Ref<HTMLButtonElement>;
  scrollBodyRef?: RefObject<HTMLElement | null>;
  titleId: string;
  /** 제목 위 작은 글씨. 없으면 제목만 그린다. */
  eyebrow?: ReactNode;
  title: ReactNode;
  busy: boolean;
  /** data-pull-refresh-draft 값. 주지 않으면 속성을 그리지 않는다. */
  draft?: boolean;
  closeDisabled: boolean;
  onClose: () => void;
  onDiscardRequest?: () => void;
  onMouseDownCapture?: (event: SyntheticEvent) => void;
  onClickCapture?: (event: SyntheticEvent) => void;
  children: ReactNode;
  /** 시트 대화상자 밖(오버레이 안)에 띄우는 확인창·팝업. 시트 위에 보인다. */
  overlay?: ReactNode;
};

type SwipeSession = {
  pointerId: number;
  startX: number;
  startY: number;
  startTime: number;
  scrollTop: number;
};

// 화면 아래에 붙는 입력 시트의 겉모양(오버레이, 대화상자, 그랩바, 제목 줄, 닫기 버튼)이다.
export function BottomSheet({
  dialogRef,
  closeButtonRef,
  scrollBodyRef,
  titleId,
  eyebrow,
  title,
  busy,
  draft,
  closeDisabled,
  onClose,
  onDiscardRequest,
  onMouseDownCapture,
  onClickCapture,
  children,
  overlay,
}: BottomSheetProps) {
  const { keyboardOpen, overlayStyle } = useKeyboardViewport();
  const swipeRef = useRef<SwipeSession | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const visibleDragOffsetY = busy || closeDisabled ? 0 : dragOffsetY;
  const heading = <h2 id={titleId} className="text-xl font-semibold text-[var(--foreground)]">{title}</h2>;

  function handleSwipeStart(event: PointerEvent<HTMLDivElement>) {
    if (busy || closeDisabled) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest("button, a, input, textarea, select")) {
      return;
    }

    swipeRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startTime: Date.now(),
      scrollTop: scrollBodyRef?.current?.scrollTop ?? 0,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }

  function handleSwipeMove(event: PointerEvent<HTMLDivElement>) {
    const session = swipeRef.current;
    if (!session || session.pointerId !== event.pointerId) return;

    const drag = measureSheetSwipeDrag({
      dx: event.clientX - session.startX,
      dy: event.clientY - session.startY,
      scrollTop: session.scrollTop,
    });
    setDragOffsetY(drag.active ? drag.offsetY : 0);
  }

  function handleSwipeEnd(event: PointerEvent<HTMLDivElement>) {
    const session = swipeRef.current;
    if (!session || session.pointerId !== event.pointerId) return;

    swipeRef.current = null;
    setDragOffsetY(0);

    const decision = resolveSheetSwipeDismiss({
      dx: event.clientX - session.startX,
      dy: event.clientY - session.startY,
      durationMs: Date.now() - session.startTime,
      scrollTop: session.scrollTop,
      busy: busy || closeDisabled,
      draft: Boolean(draft),
    });

    if (decision === "confirm-discard") {
      (onDiscardRequest ?? onClose)();
    } else if (decision === "close") {
      onClose();
    }
  }

  function handleSwipeCancel(event: PointerEvent<HTMLDivElement>) {
    if (swipeRef.current?.pointerId === event.pointerId) {
      swipeRef.current = null;
      setDragOffsetY(0);
    }
  }

  return (
    <div
      data-app-overlay
      style={overlayStyle}
      onMouseDownCapture={onMouseDownCapture}
      onClickCapture={onClickCapture}
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy && !closeDisabled) {
          onClose();
        }
      }}
      className="absolute inset-0 z-40 flex items-end bg-[var(--overlay)]"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-pull-refresh-draft={draft}
        data-pull-refresh-busy={busy}
        style={visibleDragOffsetY > 0 ? { transform: `translateY(${visibleDragOffsetY}px)` } : undefined}
        className={[
          "flex min-h-0 w-full flex-col overflow-hidden rounded-t-2xl bg-[var(--surface-elevated)] p-4 pt-3 text-[var(--foreground)] shadow-2xl ring-1 ring-[var(--border)]",
          visibleDragOffsetY === 0 ? "transition-transform duration-150 ease-out" : "",
          // 키보드가 열려 있으면 화면 아래 안전 영역이 키보드 뒤라 여백이 필요 없다.
          keyboardOpen ? "max-h-[calc(100%-1rem)] pb-3" : "max-h-[calc(100%-2rem)] pb-[calc(1rem+env(safe-area-inset-bottom))]",
        ].filter(Boolean).join(" ")}
      >
        <div
          data-sheet-drag-handle
          onPointerDown={handleSwipeStart}
          onPointerMove={handleSwipeMove}
          onPointerUp={handleSwipeEnd}
          onPointerCancel={handleSwipeCancel}
          className="mb-4 shrink-0 touch-none"
        >
          <div
            data-sheet-grabber
            aria-hidden="true"
            className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[var(--border-strong)]"
          />
          <div className="flex items-center justify-between">
            {eyebrow === undefined ? heading : (
              <div>
                <p className="text-xs font-semibold text-[var(--accent-strong)]">{eyebrow}</p>
                {heading}
              </div>
            )}
            <button
              ref={closeButtonRef}
              type="button"
              aria-label="닫기"
              disabled={closeDisabled}
              onClick={onClose}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-[var(--surface-subtle)] text-[var(--text-secondary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-50"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {children}
      </div>

      {overlay}
    </div>
  );
}
