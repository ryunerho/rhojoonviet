import type { ReactNode } from "react";

type ErrorScreenProps = {
  title: string;
  description: string;
  actions: ReactNode;
};

// 오류·없는 주소 화면. 앱과 같은 모바일 폭(데스크톱은 가운데 402px)을 쓰고, 오류 내용은 보여 주지 않는다.
export function ErrorScreen({ title, description, actions }: ErrorScreenProps) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--background)] px-4 py-[max(1.5rem,env(safe-area-inset-top))] text-[var(--foreground)]">
      <section className="w-full max-w-[402px] rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow)]">
        <p className="text-xs font-semibold text-[var(--accent-strong)]">rhojoonviet</p>
        <h1 className="mt-1 text-xl font-semibold text-[var(--foreground)]">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">{description}</p>
        <div className="mt-5 grid grid-cols-2 gap-2">{actions}</div>
      </section>
    </main>
  );
}

export const errorScreenPrimaryButtonClass =
  "flex h-11 items-center justify-center rounded-md bg-[var(--accent)] px-3 text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]";
export const errorScreenSecondaryButtonClass =
  "flex h-11 items-center justify-center rounded-md bg-[var(--surface-subtle)] px-3 text-sm font-semibold text-[var(--foreground)]";
