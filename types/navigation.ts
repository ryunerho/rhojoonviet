import type { ComponentType, SVGProps } from "react";

export type AppTabId = "spending" | "calendar" | "analytics" | "database" | "electric";

export type AppTab = {
  id: AppTabId;
  label: string;
  title: string;
  eyebrow: string;
  description: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
};
