import type { ComponentPropsWithRef, ReactNode } from "react";

type ActionButtonVariant = "primary" | "outline" | "dark" | "muted" | "danger";
type ActionButtonSize = "md" | "lg";

type ActionButtonProps = ComponentPropsWithRef<"button"> & {
  children: ReactNode;
  fullWidth?: boolean;
  size?: ActionButtonSize;
  variant?: ActionButtonVariant;
};

const baseClass =
  "inline-flex items-center justify-center gap-2 rounded-md font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:bg-[var(--surface-subtle)] disabled:text-[var(--text-muted)] disabled:opacity-70";

const sizeClasses: Record<ActionButtonSize, string> = {
  md: "h-11 px-3 text-sm",
  lg: "h-12 px-4 text-base",
};

const variantClasses: Record<ActionButtonVariant, string> = {
  primary: "bg-[var(--accent)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]",
  outline:
    "border border-[var(--accent)] bg-[var(--surface)] text-[var(--accent-strong)] disabled:border-[var(--border)] disabled:text-[var(--text-muted)]",
  dark: "bg-[var(--control-dark-bg)] text-[var(--control-dark-fg)]",
  muted: "bg-[var(--surface-subtle)] text-[var(--foreground)] disabled:text-[var(--text-muted)]",
  danger:
    "bg-[var(--danger-bg)] text-[var(--danger-fg)] disabled:bg-[var(--surface-subtle)] disabled:text-[var(--text-muted)]",
};

export function ActionButton({
  children,
  className,
  fullWidth = true,
  size = "lg",
  type = "button",
  variant = "primary",
  ...props
}: ActionButtonProps) {
  return (
    <button
      type={type}
      className={[
        baseClass,
        sizeClasses[size],
        variantClasses[variant],
        fullWidth ? "w-full" : "",
        className ?? "",
      ].join(" ")}
      {...props}
    >
      {children}
    </button>
  );
}
