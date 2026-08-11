"use client";

import { useCallback, useMemo, useState } from "react";

import { AnalyticsView } from "@/components/analytics/analytics-view";
import { CalendarView } from "@/components/calendar/calendar-view";
import { DatabaseView } from "@/components/database/database-view";
import { ElectricView } from "@/components/electric/electric-view";
import { ExchangeCalculator } from "@/components/forms/exchange-calculator";
import { PwaStatusBanner } from "@/components/pwa/pwa-status-banner";
import { BottomTabNav } from "@/components/tabs/bottom-tab-nav";
import { APP_TABS } from "@/components/tabs/tab-config";
import { TabPlaceholder } from "@/components/tabs/tab-placeholder";
import type { AppTabId } from "@/types/navigation";

type AppShellProps = {
  initialTab?: AppTabId;
};

export function AppShell({ initialTab = "calendar" }: AppShellProps) {
  const [activeTab, setActiveTab] = useState<AppTabId>(initialTab);

  const activeConfig = useMemo(
    () => APP_TABS.find((tab) => tab.id === activeTab) ?? APP_TABS[0],
    [activeTab],
  );

  const handleTabChange = useCallback((tab: AppTabId) => {
    setActiveTab(tab);

    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.replaceState(null, "", url);
  }, []);

  return (
    <main className="min-h-dvh overflow-hidden bg-[var(--background)] text-[var(--foreground)] sm:flex sm:items-center sm:justify-center sm:p-6">
      <div className="relative h-dvh w-full overflow-hidden bg-[var(--app-background)] shadow-none sm:h-[844px] sm:max-h-[calc(100dvh-3rem)] sm:w-[402px] sm:rounded-[2rem] sm:border sm:border-white/80 sm:shadow-[var(--shadow)]">
        <div className="scrollbar-hidden h-full overflow-y-auto overscroll-contain">
          <TabPlaceholder
            description={activeConfig.description}
          >
            <PwaStatusBanner />
            {activeTab === "calendar" && <CalendarView />}
            {activeTab === "analytics" && <AnalyticsView />}
            {activeTab === "calculator" && <ExchangeCalculator />}
            {activeTab === "electric" && <ElectricView />}
            {activeTab === "database" && <DatabaseView />}
          </TabPlaceholder>
        </div>

        <BottomTabNav activeTab={activeTab} tabs={APP_TABS} onTabChange={handleTabChange} />
      </div>
    </main>
  );
}
