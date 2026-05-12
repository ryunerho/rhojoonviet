import { BarChart3, CalendarDays, Database, ReceiptText, Zap } from "lucide-react";

import type { AppTab } from "@/types/navigation";

export const APP_TABS: AppTab[] = [
  {
    id: "spending",
    label: "소비",
    title: "소비",
    description: "VND/KRW 금액, 카테고리, 소비일자, 메모를 입력할 화면입니다.",
    Icon: ReceiptText,
  },
  {
    id: "calendar",
    label: "달력",
    title: "달력",
    description: "날짜별 사용 총액과 선택 날짜의 소비 세부항목을 보여줄 화면입니다.",
    Icon: CalendarDays,
  },
  {
    id: "analytics",
    label: "분석",
    title: "분석",
    description: "기간별 소비를 카테고리별 금액과 목록으로 정리할 화면입니다.",
    Icon: BarChart3,
  },
  {
    id: "electric",
    label: "전기",
    title: "전기",
    description: "일자별 계량기 수치로 월 사용량과 전기요금을 계산할 화면입니다.",
    Icon: Zap,
  },
  {
    id: "database",
    label: "DB",
    title: "DB",
    description: "전체 기간 또는 특정 기간 데이터를 Excel로 다운로드/업로드할 화면입니다.",
    Icon: Database,
  },
];
