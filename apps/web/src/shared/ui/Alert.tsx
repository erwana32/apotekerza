import type { HTMLAttributes, ReactNode } from "react";

import { cn } from "@/shared/cn";

export type AlertTone = "danger" | "warning" | "info" | "success";

const ALERT_TONES: Record<AlertTone, string> = {
  danger: "border-danger/30 bg-danger-soft text-danger",
  warning: "border-warning/30 bg-warning-soft text-warning",
  info: "border-brand-blue/30 bg-brand-blue-tint text-ink",
  success: "border-brand-green-dark/30 bg-brand-green-tint text-ink",
};

/** Alert shows a message. `tone` picks the colour; the text stays Indonesian. */
export function Alert({
  tone = "danger",
  children,
  className,
  ...props
}: HTMLAttributes<HTMLDivElement> & { tone?: AlertTone; children: ReactNode }) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn("rounded-md border px-4 py-3 text-sm", ALERT_TONES[tone], className)}
      {...props}
    >
      {children}
    </div>
  );
}
