import type { ButtonHTMLAttributes, ReactNode } from "react";

type ActionButtonVariant = "primary" | "outline" | "dark" | "muted" | "danger";
type ActionButtonSize = "md" | "lg";

type ActionButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  fullWidth?: boolean;
  size?: ActionButtonSize;
  variant?: ActionButtonVariant;
};

const baseClass =
  "inline-flex items-center justify-center gap-2 rounded-md font-semibold transition disabled:bg-slate-300 disabled:text-slate-500";

const sizeClasses: Record<ActionButtonSize, string> = {
  md: "h-11 px-3 text-sm",
  lg: "h-12 px-4 text-base",
};

const variantClasses: Record<ActionButtonVariant, string> = {
  primary: "bg-[var(--accent)] text-white hover:bg-[var(--accent-strong)]",
  outline: "border border-[var(--accent)] bg-white text-[var(--accent-strong)] disabled:border-slate-300 disabled:text-slate-400",
  dark: "bg-slate-950 text-white",
  muted: "bg-slate-100 text-slate-700 disabled:text-slate-400",
  danger: "bg-red-50 text-red-600 disabled:bg-slate-100 disabled:text-slate-400",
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
