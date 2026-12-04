import type { ReactNode } from "react";

import { cn } from "@/shared/cn";

export type RecordLayoutProps = {
  /** The form, or the read-only record. */
  children: ReactNode;
  /**
   * The side panel, normally the record's history. Leave it out when there is none to show (a new
   * record has no history yet): the form then uses the whole width.
   */
  aside?: ReactNode;
  /** The accessible name of the side panel. */
  asideLabel?: string;
  className?: string;
};

/**
 * The frame of a record with many fields (docs/design-system.md, section 3, "Record layout of a
 * master with many fields"): the form on the left, about two thirds of the width, and a side
 * panel on the right, about one third, from 1280 px (Tailwind `xl`). The panel stays in view
 * while the form scrolls and scrolls inside itself when it is taller than the window. Below
 * 1280 px both stack, the panel after the form, which is also the reading order of a screen
 * reader. Without `aside` there is no second column.
 *
 * The breakpoint is CSS, so nothing here depends on the window size in script.
 *
 * Two numbers belong to things outside this block and must change with them. The sticky page
 * header above a product form ends 5 rem below the top of the scroll area. Sticky offsets here
 * are measured from the content area's padding edge (1.5 rem further down), so `top-16` puts
 * the panel at 5.5 rem from the top of the scroll area, a 0.5 rem gap under the header.
 * Its maximum height is the window minus the 3 rem top bar, the 1.5 rem top padding, that
 * 4 rem offset, and the 1.5 rem bottom padding: `100dvh - 10rem`.
 */
export function RecordLayout({ children, aside, asideLabel = "Riwayat", className }: RecordLayoutProps) {
  return (
    <div
      className={cn(
        aside ? "space-y-6 xl:grid xl:grid-cols-[minmax(0,2fr)_minmax(20rem,1fr)] xl:items-start xl:gap-6 xl:space-y-0" : undefined,
        className,
      )}
    >
      <div className="min-w-0">{children}</div>
      {aside ? (
        <aside
          aria-label={asideLabel}
          className="xl:sticky xl:top-16 xl:z-0 xl:max-h-[calc(100dvh-10rem)] xl:overflow-y-auto"
        >
          {aside}
        </aside>
      ) : null}
    </div>
  );
}
