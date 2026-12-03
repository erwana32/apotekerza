import { ChevronLeft } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";

import { cn } from "@/shared/cn";

export type PageHeaderProps = {
  title: string;
  description?: string;
  actions?: ReactNode;
  /** One quiet line under the description, for example the `RecordMeta` of a record. */
  meta?: ReactNode;
  /** A way back to the parent list, shown above the title (for example "Produk"). */
  back?: { to: string; label: string };
  className?: string;
};

/**
 * PageHeader is the heading of every screen. It also sets the document title,
 * so the browser tab always names the current screen.
 */
export function PageHeader({ title, description, meta, actions, back, className }: PageHeaderProps) {
  useEffect(() => {
    document.title = `${title} · Apotek Erza`;
  }, [title]);

  return (
    <header className={cn("mb-4 flex flex-wrap items-start justify-between gap-3", className)}>
      <div className="min-w-0">
        {back && (
          <Link
            to={back.to}
            className="mb-1 -ml-1 inline-flex items-center gap-0.5 rounded-md px-1 text-sm text-ink-muted hover:bg-brand-pink-tint hover:text-ink print:hidden"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
            {back.label}
          </Link>
        )}
        <h1 className="text-xl font-semibold text-ink">{title}</h1>
        {description && <p className="mt-0.5 text-sm text-ink-muted">{description}</p>}
        {meta && <div className="mt-1.5">{meta}</div>}
      </div>
      {actions && <div className="flex items-center gap-2 print:hidden">{actions}</div>}
    </header>
  );
}
