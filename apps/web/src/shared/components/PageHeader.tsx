import { ArrowLeft } from "lucide-react";
import { useContext, useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";

import { cn } from "@/shared/cn";
import { Button } from "@/shared/ui/Button";
import { Tooltip } from "@/shared/ui/Tooltip";

import { PageActionsSlotContext } from "./pageActionsSlot";
import { usePageTitle } from "./pageTitle";

export type PageHeaderProps = {
  title: string;
  actions?: ReactNode;
  /** A small fact next to the title, for example the status badge of a record. */
  meta?: ReactNode;
  /** A way back to the parent list, shown above the title (for example "Produk"). */
  back?: { to: string; label: string };
  className?: string;
};

/**
 * PageHeader is the heading of every screen. It also sets the document title,
 * so the browser tab always names the current screen. It has no subtitle: what
 * a screen is for is clear from its title, its fields carry their own hints, and
 * who changed a record and when is in the history, not in the header.
 */
export function PageHeader({ title, meta, actions, back, className }: PageHeaderProps) {
  useEffect(() => {
    document.title = `${title} · Apotek Erza`;
  }, [title]);
  usePageTitle(title);
  const { setSlot, setTabsSlot, toolbarActive, tabsActive } = useContext(PageActionsSlotContext);

  return (
    <header
      className={cn(
        "mb-4 flex flex-wrap items-start justify-between gap-3",
        // A form's Batal and Simpan live in this row and the row stays at the top while the form scrolls.
        toolbarActive &&
          "sticky -top-4 z-10 -mx-4 items-center border-b border-line bg-surface-muted px-4 pt-2 md:-top-5 md:-mx-5 md:px-5 lg:-top-6 lg:-mx-6 lg:px-6",
        // Without tabs the row has room under it; with tabs the tabs sit on the border.
        toolbarActive && (tabsActive ? "gap-y-1 pb-0" : "pb-2"),
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-2">
        {back && (
          <Tooltip content={`Kembali ke ${back.label}`} align="start">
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
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-xl font-semibold text-ink">{title}</h1>
            {meta}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2 print:hidden">
        {actions}
        {/* Where a form without tabs draws its Batal and Simpan (`pageActionsSlot`); it adds no box of its own. */}
        <div ref={setSlot} className="contents" />
      </div>
      {/* Where the tabs of a form go (`pageActionsSlot`): a row of their own under the title, empty for other screens. */}
      <div ref={setTabsSlot} className="min-w-0 basis-full empty:hidden print:hidden" />
    </header>
  );
}
