"use client";

import { X } from "lucide-react";
import type { ReactNode, Ref, SyntheticEvent } from "react";

import { useKeyboardViewport } from "@/components/ui/use-keyboard-viewport";

type BottomSheetProps = {
  // 포커스 가두기(useModalDialogFocus)는 각 화면이 정하고, ref만 받아서 대화상자에 붙인다.
  dialogRef: Ref<HTMLDivElement>;
  closeButtonRef?: Ref<HTMLButtonElement>;
  titleId: string;
  /** 제목 위 작은 글씨. 없으면 제목만 그린다. */
  eyebrow?: ReactNode;
  title: ReactNode;
  busy: boolean;
  /** data-pull-refresh-draft 값. 주지 않으면 속성을 그리지 않는다. */
  draft?: boolean;
  closeDisabled: boolean;
  onClose: () => void;
  onMouseDownCapture?: (event: SyntheticEvent) => void;
  onClickCapture?: (event: SyntheticEvent) => void;
  children: ReactNode;
  /** 시트 대화상자 밖(오버레이 안)에 띄우는 확인창·팝업. 시트 위에 보인다. */
  overlay?: ReactNode;
};

// 화면 아래에 붙는 입력 시트의 겉모양(오버레이, 대화상자, 제목 줄, 닫기 버튼)이다.
export function BottomSheet({
  dialogRef,
  closeButtonRef,
  titleId,
  eyebrow,
  title,
  busy,
  draft,
  closeDisabled,
  onClose,
  onMouseDownCapture,
  onClickCapture,
  children,
  overlay,
}: BottomSheetProps) {
  const { keyboardOpen, overlayStyle } = useKeyboardViewport();
  const heading = <h2 id={titleId} className="text-xl font-semibold text-slate-950">{title}</h2>;

  return (
    <div data-app-overlay style={overlayStyle} className="absolute inset-0 z-40 flex items-end bg-slate-950/35">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-pull-refresh-draft={draft}
        data-pull-refresh-busy={busy}
        className={[
          "flex min-h-0 w-full flex-col overflow-hidden rounded-t-2xl bg-white p-4 shadow-2xl",
          // 키보드가 열려 있으면 화면 아래 안전 영역이 키보드 뒤라 여백이 필요 없다.
          keyboardOpen ? "max-h-[calc(100%-1rem)] pb-3" : "max-h-[calc(100%-2rem)] pb-[calc(1rem+env(safe-area-inset-bottom))]",
        ].join(" ")}
        onMouseDownCapture={onMouseDownCapture}
        onClickCapture={onClickCapture}
      >
        <div className="mb-4 flex shrink-0 items-center justify-between">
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
            className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-slate-100 text-slate-600 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {children}
      </div>

      {overlay}
    </div>
  );
}
