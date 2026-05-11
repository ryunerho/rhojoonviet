import type { CalendarTransaction } from "@/types/calendar";
import type { SpendingCategory } from "@/types/transactions";

export type AnalyticsResponse = {
  transactions: CalendarTransaction[];
  supabaseConfigured: boolean;
};

export type CategorySummary = {
  category: SpendingCategory;
  amount: string;
  percent: number;
  count: number;
  color: string;
};
