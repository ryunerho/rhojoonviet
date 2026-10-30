"use client";

import { SPENDING_CATEGORIES, type SpendingCategory } from "@/types/transactions";

type CategoryChipsProps = {
  value: SpendingCategory;
  disabled?: boolean;
  onChange: (category: SpendingCategory) => void;
};

export function CategoryChips({ value, disabled = false, onChange }: CategoryChipsProps) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 block text-xs font-semibold text-slate-600">카테고리</legend>
      <div className="grid grid-cols-6 gap-1.5">
        {SPENDING_CATEGORIES.map((category) => {
          const selected = category === value;

          return (
            <button
              key={category}
              type="button"
              aria-pressed={selected}
              disabled={disabled}
              onClick={() => onChange(category)}
              className={[
                "h-11 min-w-0 rounded-md border text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-50",
                selected
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-strong)]"
                  : "border-slate-300 bg-white text-slate-600",
              ].join(" ")}
            >
              {category}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
