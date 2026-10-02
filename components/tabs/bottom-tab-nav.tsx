"use client";

import type { AppTab, AppTabId } from "@/types/navigation";

type BottomTabNavProps = {
  activeTab: AppTabId;
  tabs: AppTab[];
  onTabChange: (tab: AppTabId) => void;
  documentScroll?: boolean;
};

export function BottomTabNav({ activeTab, tabs, onTabChange, documentScroll = false }: BottomTabNavProps) {
  return (
    <nav
      aria-label="하단 탭"
      className={`${documentScroll ? "fixed sm:left-1/2 sm:right-auto sm:w-[378px] sm:-translate-x-1/2" : "absolute"} inset-x-3 z-30 rounded-xl border border-[var(--border)] bg-white/95 px-1.5 py-1.5 shadow-[0_-14px_34px_rgba(15,23,42,0.16)] backdrop-blur`}
      style={{ bottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
    >
      <div className="grid grid-cols-5 gap-1">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab;
          const Icon = tab.Icon;

          return (
            <button
              key={tab.id}
              type="button"
              aria-label={`${tab.label} 탭`}
              aria-current={isActive ? "page" : undefined}
              onClick={() => onTabChange(tab.id)}
              className={[
                "flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg px-1 py-1 text-center text-[10px] font-semibold leading-none transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-white",
                isActive
                  ? "bg-[var(--accent-soft)] text-[var(--accent-strong)] shadow-sm"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-800",
              ].join(" ")}
            >
              <Icon aria-hidden="true" className="h-4 w-4" strokeWidth={2.2} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
