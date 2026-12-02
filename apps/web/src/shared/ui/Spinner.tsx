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

/** EmptyState fills a table body or a page when there is no data. */
export function EmptyState({ children }: { children: string }) {
  return <p className="px-3 py-8 text-center text-sm text-ink-muted">{children}</p>;
}
