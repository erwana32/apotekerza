import type { ComponentType } from "react";
import { cn } from "@/shared/cn";

export type TransactionSummaryCardProps = {
  /** Human-readable label. */
  label: string;
  /** The main figure as a string (already formatted). */
  value: string;
  /** Icon component above the title. */
  icon: ComponentType<{ className?: string }>;
  /** Optional period / sub-label. */
  period?: string;
  className?: string;
};

/**
 * TransactionSummaryCard — card with a thin 1 px top border that uses a
 * blue–pink–green gradient and an icon above the title
 * (docs/branding.md "Dashboard references").
 */
export function TransactionSummaryCard({
  label,
  value,
  icon: Icon,
  period,
  className,
}: TransactionSummaryCardProps) {
  return (
    <article
      className={cn(
        "relative rounded-2xl border border-line bg-surface p-5 shadow-sm before:absolute before:top-0 before:left-0 before:right-0 before:h-[1px] before:bg-gradient-to-r before:from-brand-blue-dark before:via-brand-pink-dark before:to-brand-green-dark",
        className,
      )}
    >
      <div className="flex items-center justify-center">
        <span className="size-10 flex items-center justify-center rounded-full bg-brand-blue-tint text-brand-blue-dark">
          <Icon className="size-5" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 text-center text-sm text-ink-muted">{label}</p>
      <p className="mt-1 text-center text-2xl font-bold text-ink tabular-nums">{value}</p>
      {period && <p className="mt-1 text-center text-sm text-ink-muted">{period}</p>}
    </article>
  );
}