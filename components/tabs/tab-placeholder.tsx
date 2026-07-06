import type { ReactNode } from "react";

type TabPlaceholderProps = {
  description: string;
  children?: ReactNode;
};

export function TabPlaceholder({ description, children }: TabPlaceholderProps) {
  return (
    <section className="flex min-h-full flex-col px-4 pb-[calc(6.75rem+env(safe-area-inset-bottom))] pt-4 sm:px-5">
      <div className="w-full min-w-0">
        {children ?? <p className="text-sm leading-6 text-[var(--muted)]">{description}</p>}
      </div>
    </section>
  );
}
