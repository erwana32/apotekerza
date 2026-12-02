import { Download, Search } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";

import { PrintButton } from "./PrintButton";

export type ListToolbarProps = {
  /** Controlled search box. The screen decides how to debounce and fetch. */
  search?: {
    value: string;
    onChange: (value: string) => void;
    label?: string;
    placeholder?: string;
  };
  /** Extra filters, applied to the loaded rows in the browser (decision 4). */
  filters?: ReactNode;
  /** Export the rows currently loaded (decision 3). */
  onExportCsv?: () => void;
  exportDisabled?: boolean;
  /** Extra controls before the export button, for example the column picker. */
  extraActions?: ReactNode;
};

/**
 * ListToolbar is the shared header of every list view (ADR-0010): search,
 * filters, CSV export of the loaded rows, and browser print. Screens compose it
 * instead of building their own, so every list looks and behaves the same.
 */
export function ListToolbar({
  search,
  filters,
  onExportCsv,
  exportDisabled,
  extraActions,
}: ListToolbarProps) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3 print:hidden">
      <div className="flex flex-1 flex-wrap items-end gap-3">
        {search && (
          <div className="w-full sm:w-64">
            <Label htmlFor="list-search">{search.label ?? "Cari"}</Label>
            <div className="relative mt-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
              />
              <Input
                id="list-search"
                className="pl-9"
                value={search.value}
                onChange={(event) => search.onChange(event.target.value)}
                placeholder={search.placeholder}
              />
            </div>
          </div>
        )}
        {filters}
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
  );
}
