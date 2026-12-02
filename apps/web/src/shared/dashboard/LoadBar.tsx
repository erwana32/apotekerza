import { cn } from "@/shared/cn";

export type LoadBarProps = {
  /** Value 0–100. */
  value: number;
  /** If true, uses the rank-1 gradient (blue → pink). */
  rankOne?: boolean;
  /** Height in pixels; default 6. */
  height?: number;
  className?: string;
};

/**
 * LoadBar — 6 px tall progress bar used on the dashboard cards
 * (docs/branding.md "Dashboard references"). Track is `surface-muted`,
 * fill is a blue gradient; rank 1 uses blue → pink.
 */
export function LoadBar({ value, rankOne = false, height = 6, className }: LoadBarProps) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn(
        "relative w-full overflow-hidden rounded-full bg-surface-muted",
        className,
      )}
      // Inline, not a `h-[Npx]` class built at run time: Tailwind only emits
      // classes it can read as whole strings in the source.
      style={{ height }}
    >
      <div
        className={cn(
          "h-full rounded-full transition-all duration-300",
          rankOne
            ? "bg-gradient-to-r from-brand-blue-dark to-brand-pink-dark"
            : "bg-gradient-to-r from-brand-blue-dark to-brand-blue",
        )}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}