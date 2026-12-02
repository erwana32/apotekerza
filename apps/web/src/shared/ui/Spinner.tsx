import { Inbox, SearchX, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/shared/cn";

/** Spinner is the loading indicator; the label is announced to screen readers. */
export function Spinner({ label = "Memuat…", className }: { label?: string; className?: string }) {
  return (
    <span role="status" className={cn("inline-flex items-center gap-2 text-sm text-ink-muted", className)}>
      <span
        aria-hidden="true"
        className="size-4 animate-spin rounded-full border-2 border-line-strong border-t-brand-blue-dark"
      />
      <span>{label}</span>
    </span>
  );
}

export type EmptyStateProps = {
  /** What is missing, in one sentence. */
  children: string;
  /** One more sentence on what to do about it. */
  hint?: string;
  /**
   * `empty` is a list with no records yet; `no-match` is a list whose search or
   * filter found nothing. They get different words and icons because the next
   * step differs: add a record, or change the filter.
   */
  kind?: "empty" | "no-match";
  /** The next step as a button, for example "Produk baru" or "Hapus filter". */
  action?: ReactNode;
  /** Replaces the icon of `kind`, for example on the no-access page. */
  icon?: LucideIcon;
};

/** EmptyState fills a table body or a page when there is no data. */
export function EmptyState({ children, hint, kind = "empty", action, icon }: EmptyStateProps) {
  const Icon = icon ?? (kind === "empty" ? Inbox : SearchX);
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <span className="flex size-10 items-center justify-center rounded-full bg-surface-muted text-ink-muted">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div>
        <p className="text-sm font-medium text-ink">{children}</p>
        {hint && <p className="mt-1 text-sm text-ink-muted">{hint}</p>}
      </div>
      {action}
    </div>
  );
}
