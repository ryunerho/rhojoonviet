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
      <legend className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">카테고리</legend>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(3rem,1fr))] gap-1.5">
        {SPENDING_CATEGORIES.map((category) => {
          const selected = category === value;

          return (
            <button
              key={category}
              type="button"
              aria-pressed={selected}
              disabled={disabled}
              // 칩을 눌러도 금액·메모 칸의 포커스를 뺏지 않는다. 포커스가 빠지면 iPhone 키보드가 닫힌다.
              // 선택은 onClick에서 처리하고, Tab 키로 칩에 이동하는 키보드 사용은 그대로 둔다.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onChange(category)}
              className={[
                "min-h-11 min-w-0 rounded-md border px-2 py-1.5 text-sm font-semibold leading-tight transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-50",
                selected
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-strong)]"
                  : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-secondary)]",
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
