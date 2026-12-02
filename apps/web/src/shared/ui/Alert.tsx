import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";

import { cn } from "@/shared/cn";

export type AlertTone = "danger" | "warning" | "info" | "success";

const ALERT_TONES: Record<AlertTone, string> = {
  danger: "border-danger/30 bg-danger-soft text-danger",
  warning: "border-warning/30 bg-warning-soft text-warning",
  info: "border-brand-blue-dark/30 bg-brand-blue-tint text-ink",
  success: "border-brand-green-dark/30 bg-brand-green-tint text-ink",
};

const ALERT_ICONS = {
  danger: CircleAlert,
  warning: TriangleAlert,
  info: Info,
  success: CircleCheck,
} as const;

const ICON_TONES: Record<AlertTone, string> = {
  danger: "text-danger",
  warning: "text-warning",
  info: "text-brand-blue-dark",
  success: "text-brand-green-dark",
};

export type AlertProps = Omit<HTMLAttributes<HTMLDivElement>, "title"> & {
  tone?: AlertTone;
  children: ReactNode;
  /** A button or link at the end, for the next step ("Coba lagi", "Tutup"). */
  action?: ReactNode;
};

/**
 * Alert shows a message. `tone` picks the colour and the icon, so the tone is
 * never colour alone; the text stays Indonesian and says what to do next.
 * Danger is announced at once (`role="alert"`), the others politely.
 */
export function Alert({ tone = "danger", children, action, className, ...props }: AlertProps) {
  const Icon = ALERT_ICONS[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-3 rounded-lg border px-4 py-3 text-sm",
        ALERT_TONES[tone],
        className,
      )}
      {...props}
    >
      <Icon className={cn("mt-0.5 size-4 shrink-0", ICON_TONES[tone])} aria-hidden="true" />
      <div className="min-w-0 flex-1">{children}</div>
      {action && <div className="-my-1 shrink-0">{action}</div>}
    </div>
  );
}
