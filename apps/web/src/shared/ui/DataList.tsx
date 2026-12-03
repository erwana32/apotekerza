import type { ReactNode } from "react";

import { cn } from "@/shared/cn";

/** DataList is the grid of label and value pairs of a read-only record. */
export function DataList({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={cn("grid gap-4 sm:grid-cols-2", className)}>{children}</dl>;
}

export type DataItemProps = {
  label: string;
  children: ReactNode;
  className?: string;
  /** Extra classes of the value, for example `tabular-nums` for a number. */
  valueClassName?: string;
};

/**
 * DataItem is one label and value of a read-only record. It looks like the view
 * mode of a form (`.view-mode` in `index.css`), so every screen that shows a
 * record reads the same way: the label is the quiet part, and the value is the
 * strong part with a hairline under it, so an empty value is still a field with
 * nothing in it. An empty value shows `—` (`EMPTY_PLACEHOLDER`) from the caller.
 */
export function DataItem({ label, children, className, valueClassName }: DataItemProps) {
  return (
    <div className={className}>
      <dt className="text-sm font-medium text-ink-muted">{label}</dt>
      <dd
        className={cn(
          "mt-1 flex min-h-8 items-center border-b border-line-strong text-sm text-ink",
          valueClassName,
        )}
      >
        {children}
      </dd>
    </div>
  );
}
