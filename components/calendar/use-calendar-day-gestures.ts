"use client";

import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { flushSync } from "react-dom";

import {
  hasCalendarTouchMoved,
  isCalendarDoubleTap,
  type CalendarTouchTap,
} from "@/lib/calendar/touch-gesture";

// 달력 날짜 칸의 터치·두 번 탭·길게 누르기로 빠른 입력 시트를 연다. 상태는 달력 화면이 갖고, 여기서는 setter만 받는다.

// iPhone은 두 번째 탭의 pointerup 뒤 26~48ms에 dblclick을 보내고, 시트는 그 안에서 연다(Task 32 실기기 기록).
// 이 타이머는 dblclick이 오지 않는 입력 장치용 예비 경로라 dblclick보다 충분히 늦게 둔다.
const QUICK_ADD_OPEN_DELAY_MS = 250;

type ActiveTouchGesture = {
  date: string;
  moved: boolean;
  pointerId: number;
  startX: number;
  startY: number;
};

type CalendarDayGestureOptions = {
  setSelectedDate: Dispatch<SetStateAction<string | null>>;
  setEditMessage: Dispatch<SetStateAction<string>>;
  setQuickAddAutoFocus: Dispatch<SetStateAction<boolean>>;
  setQuickAddDate: Dispatch<SetStateAction<string | null>>;
};

export function useCalendarDayGestures({
  setSelectedDate,
  setEditMessage,
  setQuickAddAutoFocus,
  setQuickAddDate,
}: CalendarDayGestureOptions) {
  const activeTouchGestureRef = useRef<ActiveTouchGesture | null>(null);
  const longPressTimeoutRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const quickAddOpenTimeoutRef = useRef<number | null>(null);
  const lastTouchTapRef = useRef<CalendarTouchTap | null>(null);
  const lastTouchPointerUpAtRef = useRef(0);

  useEffect(() => () => {
    if (longPressTimeoutRef.current) {
      window.clearTimeout(longPressTimeoutRef.current);
    }

    if (quickAddOpenTimeoutRef.current) {
      window.clearTimeout(quickAddOpenTimeoutRef.current);
    }
  }, []);

  function clearLongPressTimer() {
    if (longPressTimeoutRef.current) {
      window.clearTimeout(longPressTimeoutRef.current);
      longPressTimeoutRef.current = null;
    }
  }

  function clearTextSelection() {
    window.getSelection()?.removeAllRanges();
  }

  function clearScheduledQuickAdd() {
    if (quickAddOpenTimeoutRef.current) {
      window.clearTimeout(quickAddOpenTimeoutRef.current);
      quickAddOpenTimeoutRef.current = null;
    }
  }

  function focusQuickAddAmount() {
    const input = document.querySelector<HTMLInputElement>("[data-quick-add-amount]");

    if (!input) return;

    // iPhone은 탭 처리 밖에서 이미 포커스가 간 칸에 다시 focus()하면 키보드만 띄우고 입력을 연결하지 않는다.
    // 한 번 풀었다가 탭 처리 안에서 새로 포커스를 준다.
    if (document.activeElement === input) {
      input.blur();
    }

    input.focus({ preventScroll: true });
  }

  // autoFocus=false: 시트가 탭 처리 밖에서 열려 포커스를 나중에 손을 뗄 때 직접 주는 경우(길게 누르기).
  function openQuickAdd(date: string, autoFocus = true) {
    clearScheduledQuickAdd();
    lastTouchTapRef.current = null;
    setSelectedDate(date);
    setEditMessage("");
    setQuickAddAutoFocus(autoFocus);
    setQuickAddDate(date);
  }

  // iPhone 두 번 탭은 dblclick 처리 안에서만 사용자 동작으로 인정된 채 시트를 열 수 있다.
  // 시트를 즉시 그리고 같은 처리 안에서 금액 칸에 포커스를 줘야 키보드와 입력이 연결된다.
  function openQuickAddWithFocus(date: string) {
    flushSync(() => openQuickAdd(date));
    focusQuickAddAmount();
  }

  function handleSelectDate(date: string) {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }

    setSelectedDate(date);
  }

  function handleTouchDateRelease(date: string, timestamp: number) {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      lastTouchTapRef.current = null;
      // 길게 누르기로 이미 열린 시트는 손을 떼는 탭 처리 안에서 포커스를 줘야 iOS 키보드가 뜬다.
      focusQuickAddAmount();
      return;
    }

    if (isCalendarDoubleTap(lastTouchTapRef.current, date, timestamp)) {
      lastTouchTapRef.current = null;
      clearScheduledQuickAdd();
      // iPhone은 곧 오는 dblclick에서 시트를 연다(openQuickAddWithFocus). 이 타이머는 dblclick이 없는 기기용 예비다.
      quickAddOpenTimeoutRef.current = window.setTimeout(() => {
        quickAddOpenTimeoutRef.current = null;
        openQuickAdd(date);
      }, QUICK_ADD_OPEN_DELAY_MS);
      return;
    }

    lastTouchTapRef.current = { date, timestamp };
    setSelectedDate(date);
  }

  function startTouchGesture(
    date: string,
    pointerId: number,
    clientX: number,
    clientY: number,
  ) {
    longPressTriggeredRef.current = false;
    clearLongPressTimer();
    activeTouchGestureRef.current = {
      date,
      moved: false,
      pointerId,
      startX: clientX,
      startY: clientY,
    };
    longPressTimeoutRef.current = window.setTimeout(() => {
      const gesture = activeTouchGestureRef.current;

      if (!gesture || gesture.pointerId !== pointerId || gesture.moved) {
        return;
      }

      longPressTriggeredRef.current = true;
      // 누르고 있는 동안 연 시트는 탭 처리 밖이라 여기서 포커스를 주지 않는다. 손을 뗄 때 준다.
      openQuickAdd(gesture.date, false);
    }, 550);
  }

  function updateTouchGesture(pointerId: number, clientX: number, clientY: number) {
    const gesture = activeTouchGestureRef.current;

    if (!gesture || gesture.pointerId !== pointerId || gesture.moved) {
      return;
    }

    if (hasCalendarTouchMoved(gesture.startX, gesture.startY, clientX, clientY)) {
      gesture.moved = true;
      lastTouchTapRef.current = null;
      clearLongPressTimer();
    }
  }

  function finishTouchGesture(pointerId: number) {
    const gesture = activeTouchGestureRef.current;

    if (!gesture || gesture.pointerId !== pointerId) {
      return false;
    }

    activeTouchGestureRef.current = null;

    if (gesture.moved) {
      longPressTriggeredRef.current = false;
      lastTouchTapRef.current = null;
      return false;
    }

    return true;
  }

  function cancelTouchGesture(pointerId: number) {
    if (activeTouchGestureRef.current?.pointerId === pointerId) {
      activeTouchGestureRef.current = null;
    }

    longPressTriggeredRef.current = false;
    lastTouchTapRef.current = null;
    clearLongPressTimer();
  }

  return {
    lastTouchPointerUpAtRef,
    clearLongPressTimer,
    clearTextSelection,
    clearScheduledQuickAdd,
    openQuickAdd,
    openQuickAddWithFocus,
    handleSelectDate,
    handleTouchDateRelease,
    startTouchGesture,
    updateTouchGesture,
    finishTouchGesture,
    cancelTouchGesture,
  };
}
