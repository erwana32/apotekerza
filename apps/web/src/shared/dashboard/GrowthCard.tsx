import { cn } from "@/shared/cn";

type Trend = "up" | "down" | "neutral";

export type GrowthCardProps = {
  /** Human-readable label (e.g. "Penjualan harian"). */
  label: string;
  /** The main figure as a string (already formatted). */
  value: string;
  /** Optional trend chip; omitted if trend is neutral or not provided. */
  trend?: Trend;
  /** Optional trend label shown next to the chip. */
  trendLabel?: string;
  className?: string;
};

/**
 * GrowthCard — compact card with a value, label, and optional delta chip
 * in the top-right corner (docs/branding.md "Dashboard references").
 * Colours use the interface tokens only.
 */
export function GrowthCard({
  label,
  value,
  trend,
  trendLabel,
  className,
}: GrowthCardProps) {
  return (
    <article
      className={cn(
        "relative rounded-2xl border border-line bg-surface p-4 shadow-sm",
        className,
      )}
    >
      {trend && trend !== "neutral" && (
        <span
          data-testid="trend-chip"
          className={cn(
            "absolute top-4 right-4 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
            trend === "up"
              ? "bg-brand-green-tint text-brand-green-dark"
              : "bg-brand-pink-tint text-brand-pink-dark",
          )}
        >
          {trend === "up" ? "▲" : "▼"}
          {trendLabel && <span>{trendLabel}</span>}
        </span>
      )}
      <p className="text-sm text-ink-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold text-ink tabular-nums">{value}</p>
    </article>
  );
}