import type { ReactNode } from "react";

type TabPlaceholderProps = {
  title: string;
  description: string;
  children?: ReactNode;
};

export function TabPlaceholder({ title, description, children }: TabPlaceholderProps) {
  return (
    <section className="flex min-h-full flex-col gap-5 px-5 pb-28 pt-5">
      <header>
        <h1 className="text-3xl font-semibold text-slate-950">{title}</h1>
      </header>

      <div>{children ?? <p className="text-sm leading-6 text-[var(--muted)]">{description}</p>}</div>
    </section>
  );
}
