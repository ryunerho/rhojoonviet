import { AlertCircle, CheckCircle2 } from "lucide-react";
import type { ReactNode } from "react";

export type StatusMessageTone = "success" | "error" | "info" | "neutral";

type StatusMessageProps = {
  children: ReactNode;
  id?: string;
  role?: "status" | "alert";
  className?: string;
  showIcon?: boolean;
  size?: "xs" | "sm";
  tone: StatusMessageTone | "idle";
};

const toneClasses: Record<StatusMessageTone, string> = {
  success: "bg-[var(--success-bg)] text-[var(--success-fg)]",
  error: "bg-[var(--danger-bg)] text-[var(--danger-fg)]",
  info: "bg-[var(--warning-bg)] text-[var(--warning-fg)]",
  neutral: "bg-[var(--neutral-bg)] text-[var(--neutral-fg)]",
};

const sizeClasses = {
  xs: "text-xs",
  sm: "text-sm",
};

export function StatusMessage({
  children,
  id,
  role,
  className,
  showIcon = false,
  size = "sm",
  tone,
}: StatusMessageProps) {
  const resolvedTone = tone === "idle" ? "neutral" : tone;
  const resolvedRole = role ?? (resolvedTone === "error" ? "alert" : "status");
  const Icon = resolvedTone === "success" ? CheckCircle2 : AlertCircle;

  return (
    <div
      id={id}
      role={resolvedRole}
      aria-atomic="true"
      className={[
        "rounded-md px-3 py-2 font-semibold leading-5",
        showIcon ? "flex gap-2" : "",
        sizeClasses[size],
        toneClasses[resolvedTone],
        className ?? "",
      ].join(" ")}
    >
      {showIcon ? <Icon className="mt-0.5 h-4 w-4 shrink-0" /> : null}
      {showIcon ? <span>{children}</span> : children}
    </div>
  );
}
