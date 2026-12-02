"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";

import { addMonths, isMonthValue } from "@/lib/calendar/date";

type MonthNavProps = {
  month: string;
  setMonth: Dispatch<SetStateAction<string>>;
  /** 화면 낭독기가 읽는 월 입력 칸 이름 (예: "달력 조회 월") */
  label: string;
  /** 달이 바뀌기 직전에 함께 할 일 (예: 달력의 선택 날짜 지우기) */
  onBeforeChange?: () => void;
};

// 달력·분석 머리의 이전 달 / 월 입력 / 다음 달 줄이다.
export function MonthNav({ month, setMonth, label, onBeforeChange }: MonthNavProps) {
  return (
    <div className="mb-4 flex items-center justify-between">
      <button
        type="button"
        aria-label="이전 월"
        onClick={() => {
          onBeforeChange?.();
          setMonth((current) => addMonths(current, -1));
        }}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <label className="min-w-0 flex-1 px-3 text-center">
        <span className="sr-only">{label}</span>
        <input
          type="month"
          value={month}
          onChange={(event) => {
            // 날짜 선택 창의 "지우기" 등으로 칸이 비면 값이 ""가 된다. 그때는 보던 달을 그대로 둔다.
            if (!isMonthValue(event.target.value)) return;
            onBeforeChange?.();
            setMonth(event.target.value);
          }}
          className="h-11 w-full max-w-44 min-w-0 rounded-md border border-white/35 bg-white/10 px-2 py-1 text-center text-sm font-semibold leading-none text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        />
      </label>
      <button
        type="button"
        aria-label="다음 월"
        onClick={() => {
          onBeforeChange?.();
          setMonth((current) => addMonths(current, 1));
        }}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <ChevronRight className="h-5 w-5" />
      </button>
    </div>
  );
}
