import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type {
  TableHTMLAttributes,
  TdHTMLAttributes,
  ThHTMLAttributes,
} from "react";

import { cn } from "@/shared/cn";
import { formatNumber } from "@/shared/format";

export type TableProps = TableHTMLAttributes<HTMLTableElement> & {
  /**
   * Keeps the header row on screen while a long list scrolls. The table then
   * scrolls inside its own frame (at most 70 % of the window height), because a
   * sticky header cannot work inside a container that scrolls sideways only.
   * Use it for lists that load many rows; leave it off in forms and dialogs.
   */
  stickyHeader?: boolean;
  /**
   * One line per cell and frozen edges: the first two columns (the row number "No." and the name, so the 3.5 rem of the number column is also the left offset of the name) and the last column (the actions): a table wider than its frame
   * scrolls sideways instead of breaking money, codes, and headings over several
   * lines. Use it for lists with many columns. Put the table in a `Card` with `overflow-hidden`: the frozen cells and the header have a square fill that would otherwise show outside the card's rounded corners.
   */
  scrollX?: boolean;
  /**
   * With `stickyHeader`: take the height that is left in a list page instead of a
   * fixed share of the window, so a long list fills the screen down to its pager
   * and scrolls inside, and a short one stays as short as its rows. The page is a
   * column of the full height (`h-full flex flex-col`) and the Card and CardContent
   * around the table are `flex min-h-0 flex-col`.
   */
  fill?: boolean;
};

export function Table({ className, stickyHeader = false, scrollX = false, fill = false, ...props }: TableProps) {
  return (
    <div
      className={cn(
        "w-full overflow-x-auto",
        stickyHeader && (fill ? "min-h-48 flex-1" : "max-h-[70dvh]"),
        stickyHeader &&
          "overflow-y-auto [&_th]:sticky [&_th]:top-0 [&_th]:z-1 [&_th]:bg-surface [&_th]:shadow-[0_1px_0_0] [&_th]:shadow-line",
        scrollX &&
          "[&_td]:whitespace-nowrap [&_th]:whitespace-nowrap [&_td:nth-child(-n+2)]:sticky [&_td:nth-child(-n+2)]:bg-surface [&_th:nth-child(-n+2)]:sticky [&_th:nth-child(-n+2)]:z-2 [&_th:nth-child(-n+2)]:bg-surface [&_td:nth-child(1)]:left-0 [&_th:nth-child(1)]:left-0 [&_td:nth-child(2)]:left-14 [&_th:nth-child(2)]:left-14 [&_td:nth-child(2)]:shadow-[1px_0_0_0] [&_td:nth-child(2)]:shadow-line [&_td:last-child]:sticky [&_td:last-child]:right-0 [&_td:last-child]:bg-surface [&_td:last-child]:shadow-[-1px_0_0_0] [&_td:last-child]:shadow-line [&_th:last-child]:sticky [&_th:last-child]:right-0 [&_th:last-child]:z-2 [&_th:last-child]:bg-surface",
      )}
    >
      <table className={cn("w-full border-collapse text-left text-sm", className)} {...props} />
    </div>
  );
}

export function TableHead({ className, ...props }: TableHTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn("border-b border-line", className)} {...props} />;
}

export function TableBody({ className, ...props }: TableHTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn("divide-y divide-line", className)} {...props} />;
}

export function TableRow({ className, ...props }: TableHTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn("hover:bg-brand-pink-tint hover:*:bg-brand-pink-tint!", className)} {...props} />;
}

export function TableHeaderCell({
  className,
  ...props
}: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      scope="col"
      className={cn("px-3 py-1.5 text-[0.6875rem] font-semibold tracking-wide text-ink-muted", className)}
      {...props}
    />
  );
}

export function TableCell({ className, ...props }: TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn("h-10 px-3 py-1.5 align-middle text-ink", className)} {...props} />;
}

/** The order of the column a list is sorted by; `undefined` when it is another column. */
export type SortDirection = "asc" | "desc" | undefined;

/**
 * SortableHeaderCell is a column heading that sorts the list on the server. The
 * whole heading is a button; the arrow (not colour alone) and `aria-sort` say
 * which way it is sorted. The caller decides what the next click does.
 */
export function SortableHeaderCell({
  direction,
  onSort,
  className,
  children,
  ...props
}: ThHTMLAttributes<HTMLTableCellElement> & { direction: SortDirection; onSort: () => void }) {
  const Icon = direction === "asc" ? ArrowUp : direction === "desc" ? ArrowDown : ArrowUpDown;
  return (
    <TableHeaderCell
      aria-sort={direction === "asc" ? "ascending" : direction === "desc" ? "descending" : undefined}
      className={className}
      {...props}
    >
      <button
        type="button"
        onClick={onSort}
        className={cn(
          "inline-flex items-center gap-1 rounded-md font-semibold hover:bg-brand-pink-tint hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-blue-dark",
          direction && "text-ink",
        )}
      >
        {children}
        <Icon className="size-3 shrink-0 print:hidden" aria-hidden="true" />
      </button>
    </TableHeaderCell>
  );
}

/**
 * NumberHeaderCell and NumberCell are the "No." column of every list: the
 * position of the row in what is shown (after a search or filter, and across
 * every page of the pager), counted from 1. They are a
 * counter for reading and for talking about a row, not a record number.
 */
export function NumberHeaderCell() {
  return <TableHeaderCell className="w-14 min-w-14 text-right">No.</TableHeaderCell>;
}

export function NumberCell({ index }: { index: number }) {
  return (
    <TableCell className="w-14 min-w-14 text-right text-ink-muted tabular-nums">
      {formatNumber(index + 1)}
    </TableCell>
  );
}
