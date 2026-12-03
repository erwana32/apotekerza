import { Download, Search, X } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

import { FilterDialog, type FilterDialogProps } from "./FilterDialog";
import { PrintButton } from "./PrintButton";

export type ListToolbarProps = {
  /** Controlled search box. The screen decides how to debounce and fetch. */
  search?: {
    value: string;
    onChange: (value: string) => void;
    /** The accessible name of the box (there is no visible label above it). */
    label?: string;
    placeholder?: string;
  };
  /** A control at the right end of the search box, for example the column settings icon. */
  searchAction?: ReactNode;
  /** The "Filter" button, its dialog, and the chips of the filters that are on. */
  filter?: FilterDialogProps;
  /** Export the rows currently loaded (decision 3). */
  onExportCsv?: () => void;
  exportDisabled?: boolean;
  /** Extra controls before the export button. */
  extraActions?: ReactNode;
};

/**
 * ListToolbar is the shared header of every list view (ADR-0010): one row with
 * the search box (and, inside it, the column settings when the list has them),
 * the Filter button, CSV export of the loaded rows, and browser print. The
 * filters that are on show as removable chips under the row. Screens compose it
 * instead of building their own, so every list looks and behaves the same.
 */
export function ListToolbar({
  search,
  searchAction,
  filter,
  onExportCsv,
  exportDisabled,
  extraActions,
}: ListToolbarProps) {
  return (
    <div className="mb-3 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex basis-full items-center gap-2 sm:flex-1 sm:basis-0 sm:flex-wrap">
          {search && (
            <div className="relative min-w-0 flex-1 sm:w-96 sm:flex-none">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
              />
              <Input
                id="list-search"
                aria-label={search.label ?? "Cari"}
                className={searchAction ? "pr-11 pl-9 md:pr-9" : "pl-9"}
                value={search.value}
                onChange={(event) => search.onChange(event.target.value)}
                placeholder={search.placeholder}
              />
              {searchAction && (
                <div className="absolute inset-y-0 right-1 flex items-center">{searchAction}</div>
              )}
            </div>
          )}
          {filter && <FilterDialog {...filter} />}
        </div>
        <div className="flex items-center gap-2">
          {extraActions}
          {onExportCsv && (
            <Button variant="secondary" onClick={onExportCsv} disabled={exportDisabled}>
              <Download className="size-4" aria-hidden="true" />
              Ekspor CSV
            </Button>
          )}
          <PrintButton />
        </div>
      </div>
      {filter && filter.active.length > 0 && (
        <ul aria-label="Filter yang aktif" className="mt-2 flex flex-wrap gap-2">
          {filter.active.map((item) => (
            <li key={item.key}>
              <button
                type="button"
                aria-label={`Hapus filter ${item.label}`}
                onClick={item.onRemove}
                className="inline-flex items-center gap-1 rounded-full border border-line-strong bg-surface py-0.5 pr-1.5 pl-2.5 text-xs font-medium text-ink hover:bg-brand-pink-tint"
              >
                {item.label}
                <X className="size-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
