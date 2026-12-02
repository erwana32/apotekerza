import type { ComponentType } from "react";
import { cn } from "@/shared/cn";

export type MiniCardProps = {
  /** Human-readable label. */
  label: string;
  /** The main figure as a string (already formatted). */
  value: string;
  /** Icon component (e.g. from lucide-react). */
  icon: ComponentType<{ className?: string }>;
  /** Accent colour for the 4 px left bar. Defaults to blue. */
  accent?: "blue" | "pink" | "green";
  className?: string;
};

/**
 * MiniCard — compact card with a 4 px left accent bar and an inline icon
 * (docs/branding.md "Dashboard references").
 */
export function MiniCard({ label, value, icon: Icon, accent = "blue", className }: MiniCardProps) {
  const accentClasses = {
    blue: "before:bg-brand-blue-dark",
    pink: "before:bg-brand-pink-dark",
    green: "before:bg-brand-green-dark",
  }[accent];

  return (
    <article
      className={cn(
        "relative rounded-2xl border border-line bg-surface p-4 shadow-sm flex items-center gap-3 before:absolute before:inset-y-0 before:left-0 before:w-1 before:rounded-l-2xl",
        accentClasses,
        className,
      )}
    >
      <span className="size-8 flex items-center justify-center rounded-lg bg-surface-muted text-ink-muted">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-sm text-ink-muted truncate">{label}</p>
        <p className="text-lg font-semibold text-ink tabular-nums">{value}</p>
      </div>
    </article>
  );
}