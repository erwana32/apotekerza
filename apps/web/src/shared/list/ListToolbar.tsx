import { Search } from "lucide-react";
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
};

/**
 * ListToolbar is the shared header of every list view (ADR-0010): search,
 * filters, CSV export of the loaded rows, and browser print. Screens compose it
 * instead of building their own, so every list looks and behaves the same.
 */
export function ListToolbar({ search, filters, onExportCsv, exportDisabled }: ListToolbarProps) {
  return (
    <div className="mb-4 flex flex-col gap-3 print:hidden sm:flex-row sm:items-end sm:justify-between">
      <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-end">
        {search && (
          <div className="w-full sm:max-w-xs">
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
        {onExportCsv && (
          <Button variant="secondary" onClick={onExportCsv} disabled={exportDisabled}>
            Ekspor CSV
          </Button>
        )}
        <PrintButton />
      </div>
    </div>
  );
}
