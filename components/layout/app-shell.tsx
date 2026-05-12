"use client";

import { useCallback, useMemo, useState } from "react";

import { AnalyticsView } from "@/components/analytics/analytics-view";
import { CalendarView } from "@/components/calendar/calendar-view";
import { SpendingForm } from "@/components/forms/spending-form";
import { BottomTabNav } from "@/components/tabs/bottom-tab-nav";
import { DatabasePlaceholder } from "@/components/tabs/database-placeholder";
import { ElectricPlaceholder } from "@/components/tabs/electric-placeholder";
import { APP_TABS } from "@/components/tabs/tab-config";
import { TabPlaceholder } from "@/components/tabs/tab-placeholder";
import type { AppTabId } from "@/types/navigation";

export function AppShell() {
  const [activeTab, setActiveTab] = useState<AppTabId>(getInitialTab);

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
    <main className="min-h-dvh bg-[var(--background)] text-[var(--foreground)] sm:flex sm:items-center sm:justify-center sm:p-6">
      <div className="relative min-h-dvh w-full overflow-hidden bg-[var(--app-background)] shadow-none sm:min-h-[844px] sm:max-h-[calc(100dvh-3rem)] sm:w-[402px] sm:rounded-[2rem] sm:border sm:border-white/80 sm:shadow-[var(--shadow)]">
        <div className="h-full min-h-dvh overflow-y-auto sm:min-h-[844px] sm:max-h-[calc(100dvh-3rem)]">
          <TabPlaceholder
            eyebrow={activeConfig.eyebrow}
            title={activeConfig.title}
            description={activeConfig.description}
          >
            {activeTab === "spending" && <SpendingForm />}
            {activeTab === "calendar" && <CalendarView />}
            {activeTab === "analytics" && <AnalyticsView />}
            {activeTab === "database" && <DatabasePlaceholder />}
            {activeTab === "electric" && <ElectricPlaceholder />}
          </TabPlaceholder>
        </div>

        <BottomTabNav activeTab={activeTab} tabs={APP_TABS} onTabChange={handleTabChange} />
      </div>
    </main>
  );
}

function getInitialTab(): AppTabId {
  if (typeof window === "undefined") {
    return "spending";
  }

  const tab = new URLSearchParams(window.location.search).get("tab");

  return isAppTabId(tab) ? tab : "spending";
}

function isAppTabId(value: string | null): value is AppTabId {
  return APP_TABS.some((tab) => tab.id === value);
}
