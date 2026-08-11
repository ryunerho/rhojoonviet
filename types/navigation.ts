import type { ComponentType, SVGProps } from "react";

export type AppTabId = "calendar" | "analytics" | "calculator" | "electric" | "database";

export type AppTab = {
  id: AppTabId;
  label: string;
  title: string;
  description: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
};
