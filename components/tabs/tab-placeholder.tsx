import type { ReactNode } from "react";

type TabPlaceholderProps = {
  description: string;
  children?: ReactNode;
};

export function TabPlaceholder({ description, children }: TabPlaceholderProps) {
  return (
    <section className="flex min-h-full flex-col px-5 pb-24 pt-5">
      <div>{children ?? <p className="text-sm leading-6 text-[var(--muted)]">{description}</p>}</div>
    </section>
  );
}
