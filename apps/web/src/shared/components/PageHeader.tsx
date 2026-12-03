import { ArrowLeft } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";

import { cn } from "@/shared/cn";
import { Button } from "@/shared/ui/Button";
import { Tooltip } from "@/shared/ui/Tooltip";

import { usePageTitle } from "./pageTitle";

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
  usePageTitle(title);

  return (
    <header className={cn("mb-4 flex flex-wrap items-start justify-between gap-3", className)}>
      <div className="flex min-w-0 items-start gap-2">
        {back && (
          <Tooltip content={`Kembali ke ${back.label}`}>
            <Button
              asChild
              variant="ghost"
              size="icon"
              className="-ml-1.5 size-9 text-ink-muted hover:text-ink md:-ml-1 md:size-7 print:hidden"
            >
              <Link to={back.to} aria-label={`Kembali ke ${back.label}`}>
                <ArrowLeft className="size-5" aria-hidden="true" />
              </Link>
            </Button>
          </Tooltip>
        )}
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-ink">{title}</h1>
          {description && <p className="mt-0.5 text-sm text-ink-muted">{description}</p>}
          {meta && <div className="mt-1.5">{meta}</div>}
        </div>
      </div>
      {actions && <div className="flex items-center gap-2 print:hidden">{actions}</div>}
    </header>
  );
}
