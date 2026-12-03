import { ListFilter } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/shared/ui/Button";
import { Dialog } from "@/shared/ui/Dialog";

/** One filter that is on: the chip shows `label` and `onRemove` turns it off. */
export type ActiveFilter = {
  key: string;
  /** For example "Status: Dijual". */
  label: string;
  onRemove: () => void;
};

export type FilterDialogProps = {
  /** The controls, stacked: each a `Label` over a `Select`, or a group of checkboxes. */
  fields: ReactNode;
  active: ActiveFilter[];
  /** Turns every filter off (the search box is not a filter). */
  onReset: () => void;
};

/**
 * FilterDialog is the "Filter" button of a list and the dialog it opens. The
 * button shows how many filters are on. The controls change the list as soon as
 * they are changed (the list is behind the dim layer), so there is no Apply
 * step: "Selesai" only closes the dialog, and "Reset filter" turns everything
 * off. The filters that are on are also shown as chips beside the button
 * (`ListToolbar`), so the state is visible without opening it.
 */
export function FilterDialog({ fields, active, onReset }: FilterDialogProps) {
  const [open, setOpen] = useState(false);
  const count = active.length;

  return (
    <>
      <Button
        variant="secondary"
        aria-haspopup="dialog"
        aria-label={count > 0 ? `Filter, ${count} aktif` : "Filter"}
        onClick={() => setOpen(true)}
      >
        <ListFilter className="size-4" aria-hidden="true" />
        Filter
        {count > 0 && (
          <span
            aria-hidden="true"
            className="rounded-full bg-brand-blue-dark px-1.5 text-[0.6875rem] leading-4 font-semibold text-white"
          >
            {count}
          </span>
        )}
      </Button>
      <Dialog open={open} title="Filter data" onClose={() => setOpen(false)}>
        <div className="space-y-3">{fields}</div>
        <div className="mt-5 flex items-center justify-between gap-3">
          <Button variant="ghost" onClick={onReset} disabled={count === 0}>
            Reset filter
          </Button>
          <Button onClick={() => setOpen(false)}>Selesai</Button>
        </div>
      </Dialog>
    </>
  );
}
