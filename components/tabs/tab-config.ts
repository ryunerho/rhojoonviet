import { Calculator, CalendarDays, Settings, Zap } from "lucide-react";

import { AnalyticsTabIcon } from "@/components/tabs/tab-icons";
import type { AppTab } from "@/types/navigation";

export const APP_TABS: AppTab[] = [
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
    Icon: AnalyticsTabIcon,
  },
  {
    id: "calculator",
    label: "계산",
    title: "계산",
    description: "선택 통화와 USD 금액을 KRW로 환산하고 환차익 또는 환차손을 계산합니다.",
    Icon: Calculator,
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
    label: "설정",
    title: "설정",
    description: "기준 통화를 선택하고 해당 통화의 거래 데이터를 관리합니다.",
    Icon: Settings,
  },
];
