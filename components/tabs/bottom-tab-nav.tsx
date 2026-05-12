"use client";

import type { AppTab, AppTabId } from "@/types/navigation";

type BottomTabNavProps = {
  activeTab: AppTabId;
  tabs: AppTab[];
  onTabChange: (tab: AppTabId) => void;
};

export function BottomTabNav({ activeTab, tabs, onTabChange }: BottomTabNavProps) {
  return (
    <nav
      aria-label="하단 탭"
      className="absolute inset-x-4 z-30 rounded-2xl border border-[var(--border)] bg-white/95 px-2 py-1.5 shadow-[0_-14px_34px_rgba(15,23,42,0.16)] backdrop-blur"
      style={{ bottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
    >
      <div className="grid grid-cols-5 gap-0.5">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab;
          const Icon = tab.Icon;

          return (
            <button
              key={tab.id}
              type="button"
              aria-current={isActive ? "page" : undefined}
              onClick={() => onTabChange(tab.id)}
              className={[
                "flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-center text-[10px] font-medium leading-none transition",
                isActive
                  ? "bg-[var(--accent-soft)] text-[var(--accent-strong)]"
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
