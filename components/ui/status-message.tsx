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
  success: "bg-emerald-50 text-emerald-700",
  error: "bg-red-50 text-red-700",
  info: "bg-amber-50 text-amber-700",
  neutral: "bg-slate-50 text-slate-500",
};

const sizeClasses = {
  xs: "text-xs",
  sm: "text-sm",
};

export function StatusMessage({
  children,
  id,
  role = "status",
  className,
  showIcon = false,
  size = "sm",
  tone,
}: StatusMessageProps) {
  const resolvedTone = tone === "idle" ? "neutral" : tone;
  const Icon = resolvedTone === "success" ? CheckCircle2 : AlertCircle;

  return (
    <div
      id={id}
      role={role}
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
