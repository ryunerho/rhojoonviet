"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";

import { addMonths, getMonthLabel, isMonthValue } from "@/lib/calendar/date";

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
    <div className="mb-4 flex items-center justify-between gap-1">
      <button
        type="button"
        aria-label="이전 월"
        onClick={() => {
          onBeforeChange?.();
          setMonth((current) => addMonths(current, -1));
        }}
        className="grid h-11 w-[44px] shrink-0 place-items-center rounded-md bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <label className="relative grid min-h-11 min-w-0 max-w-44 flex-1 place-items-center rounded-md border border-white/35 bg-white/10">
        <span className="sr-only">{label}</span>
        {/* 브라우저별 월 입력 아이콘 폭에 관계없이 연월을 가운데 표시하고 키보드 편집 시 기본 입력을 보여 준다. */}
        <input
          type="month"
          value={month}
          onChange={(event) => {
            // 날짜 선택 창의 "지우기" 등으로 칸이 비면 값이 ""가 된다. 그때는 보던 달을 그대로 둔다.
            if (!isMonthValue(event.target.value)) return;
            onBeforeChange?.();
            setMonth(event.target.value);
          }}
          className="peer absolute inset-0 h-full w-full min-w-0 cursor-pointer rounded-md bg-transparent text-center text-sm font-semibold text-white opacity-0 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:opacity-0"
        />
        <span aria-hidden="true" className="pointer-events-none text-center text-base font-semibold text-white peer-focus-visible:invisible">
          {getMonthLabel(month)}
        </span>
      </label>
      <button
        type="button"
        aria-label="다음 월"
        onClick={() => {
          onBeforeChange?.();
          setMonth((current) => addMonths(current, 1));
        }}
        className="grid h-11 w-[44px] shrink-0 place-items-center rounded-md bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <ChevronRight className="h-5 w-5" />
      </button>
    </div>
  );
}
