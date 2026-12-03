import { ChevronLeft, ChevronRight } from "lucide-react";

import { formatNumber } from "@/shared/format";
import { Button } from "@/shared/ui/Button";
import { Select } from "@/shared/ui/Select";

import { PAGE_SIZES, type PagedRows, type PageSize } from "./usePagedRows";

/**
 * ListPager is the footer of every list: the number of rows per page (10, 20,
 * 50, 100, or 200), the range on show with the total once everything is loaded,
 * and the previous and next buttons. It says nothing when the list is empty or
 * fits the smallest page.
 */
export function ListPager<T>({ pager }: { pager: PagedRows<T> }) {
  if (pager.hidden || pager.rows.length === 0) {
    return null;
  }
  const first = pager.offset + 1;
  const last = pager.offset + pager.rows.length;
  return (
    <nav
      aria-label="Halaman daftar"
      className="mt-3 flex shrink-0 flex-wrap items-center justify-between gap-3 text-sm text-ink-muted print:hidden"
    >
      <div className="flex items-center gap-2">
        <span>Baris per halaman</span>
        <Select
          aria-label="Baris per halaman"
          className="w-20"
          value={pager.pageSize}
          onChange={(event) => pager.setPageSize(Number(event.target.value) as PageSize)}
        >
          {PAGE_SIZES.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </Select>
      </div>
      <div className="flex items-center gap-2">
        <span aria-live="polite" className="tabular-nums">
          {formatNumber(first)}–{formatNumber(last)}
          {pager.total !== null && ` dari ${formatNumber(pager.total)}`}
        </span>
        <Button
          variant="secondary"
          size="icon"
          aria-label="Halaman sebelumnya"
          disabled={!pager.hasPrevious}
          onClick={pager.previous}
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
        </Button>
        <Button
          variant="secondary"
          size="icon"
          aria-label="Halaman berikutnya"
          loading={pager.loadingNext}
          disabled={!pager.hasNext}
          onClick={pager.next}
        >
          <ChevronRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}
