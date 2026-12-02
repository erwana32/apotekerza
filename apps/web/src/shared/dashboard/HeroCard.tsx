import { cn } from "@/shared/cn";

export type HeroCardProps = {
  /** Human-readable label. */
  label: string;
  /** The main figure as a string (already formatted). */
  value: string;
  /** Optional sub-label / period. */
  period?: string;
  className?: string;
};

/**
 * HeroCard — larger card with a thick 4 px left accent bar and a soft
 * gradient background (docs/branding.md "Dashboard references").
 */
export function HeroCard({ label, value, period, className }: HeroCardProps) {
  return (
    <article
      className={cn(
        "relative rounded-2xl border border-line bg-gradient-to-r from-brand-blue-tint via-surface to-surface p-5 shadow-sm before:absolute before:inset-y-0 before:left-0 before:w-1 before:rounded-l-2xl before:bg-brand-blue-dark",
        className,
      )}
    >
      <p className="text-sm text-ink-muted">{label}</p>
      <p className="mt-2 text-3xl font-bold text-ink tabular-nums">{value}</p>
      {period && <p className="mt-1 text-sm text-ink-muted">{period}</p>}
    </article>
  );
}