"use client";

import { Activity, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { AnalyticsView } from "@/components/analytics/analytics-view";
import { CalendarView } from "@/components/calendar/calendar-view";
import { DatabaseView } from "@/components/database/database-view";
import { ElectricView } from "@/components/electric/electric-view";
import { ExchangeCalculator } from "@/components/forms/exchange-calculator";
import { PwaStatusBanner } from "@/components/pwa/pwa-status-banner";
import { PullToRefresh } from "@/components/layout/pull-to-refresh";
import { usePullRefreshMode } from "@/components/layout/use-pull-refresh-mode";
import { BottomTabNav } from "@/components/tabs/bottom-tab-nav";
import { AppSettingsProvider } from "@/components/settings/app-settings-provider";
import { APP_TABS } from "@/components/tabs/tab-config";
import { TabPlaceholder } from "@/components/tabs/tab-placeholder";
import type { AppTabId } from "@/types/navigation";

type AppShellProps = {
  initialTab?: AppTabId;
};

export function AppShell({ initialTab = "calendar" }: AppShellProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const refreshMode = usePullRefreshMode();
  const nativeScroll = refreshMode === "native-safari";
  const [tabState, setTabState] = useState(() => ({
    activeTab: initialTab,
    visitedTabs: [initialTab],
  }));
  const activeTabRef = useRef(initialTab);
  const { activeTab, visitedTabs } = tabState;

  const activeConfig = useMemo(
    () => APP_TABS.find((tab) => tab.id === activeTab) ?? APP_TABS[0],
    [activeTab],
  );

  const activateTab = useCallback((tab: AppTabId) => {
    if (activeTabRef.current === tab) return false;
    activeTabRef.current = tab;
    setTabState((current) => ({
      activeTab: tab,
      visitedTabs: current.visitedTabs.includes(tab) ? current.visitedTabs : [...current.visitedTabs, tab],
    }));
    return true;
  }, []);

  const handleTabChange = useCallback((tab: AppTabId) => {
    if (!activateTab(tab)) return;

    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.replaceState(window.history.state, "", url);
  }, [activateTab]);

  useEffect(() => {
    const handlePopState = () => {
      const value = new URL(window.location.href).searchParams.get("tab");
      const tab = value === "spending" ? "calculator" : APP_TABS.find((item) => item.id === value)?.id ?? "calendar";
      activateTab(tab);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [activateTab]);

  return (
    <AppSettingsProvider>
    <main data-refresh-mode={refreshMode} style={nativeScroll ? { overflow: "visible" } : undefined} className="min-h-dvh overflow-hidden bg-[var(--background)] text-[var(--foreground)] sm:flex sm:items-center sm:justify-center sm:p-6">
      <div style={nativeScroll ? { height: "auto", minHeight: "100dvh", maxHeight: "none", overflow: "visible" } : undefined} className="relative flex h-dvh w-full flex-col overflow-hidden bg-[var(--app-background)] shadow-none sm:h-[844px] sm:max-h-[calc(100dvh-3rem)] sm:w-[402px] sm:rounded-[2rem] sm:border sm:border-[var(--border)] sm:shadow-[var(--shadow)]">
        <PullToRefresh scrollRef={scrollRef} mode={refreshMode} />
        {!nativeScroll && (
          <div aria-hidden="true" data-pwa-top-guard className="pwa-top-safe-guard shrink-0 bg-[var(--app-background)] sm:hidden" />
        )}
        <div ref={scrollRef} data-app-scroller className={nativeScroll ? "min-h-dvh" : "scrollbar-hidden min-h-0 flex-1 overflow-y-auto overscroll-contain"}>
          <div data-pull-refresh-content>
            <TabPlaceholder description={activeConfig.description}>
              <PwaStatusBanner />
              {visitedTabs.map((tab) => (
                <Activity key={tab} mode={activeTab === tab ? "visible" : "hidden"}>
                  {tab === "calendar" && <CalendarView />}
                  {tab === "analytics" && <AnalyticsView />}
                  {tab === "calculator" && <ExchangeCalculator />}
                  {tab === "electric" && <ElectricView />}
                  {tab === "database" && <DatabaseView />}
                </Activity>
              ))}
            </TabPlaceholder>
          </div>
        </div>

        <BottomTabNav activeTab={activeTab} tabs={APP_TABS} onTabChange={handleTabChange} documentScroll={nativeScroll} />
      </div>
    </main>
    </AppSettingsProvider>
  );
}
