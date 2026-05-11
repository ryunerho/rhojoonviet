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
      className="safe-bottom absolute inset-x-0 bottom-0 border-t border-[var(--border)] bg-white/96 px-3 pt-2 shadow-[0_-10px_30px_rgba(15,23,42,0.08)] backdrop-blur"
    >
      <div className="grid grid-cols-5 gap-1">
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
                "flex min-h-14 flex-col items-center justify-center gap-1 rounded-md px-1 text-[11px] font-medium transition",
                isActive
                  ? "bg-[var(--accent-soft)] text-[var(--accent-strong)]"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-800",
              ].join(" ")}
            >
              <Icon aria-hidden="true" className="h-5 w-5" strokeWidth={2.2} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
