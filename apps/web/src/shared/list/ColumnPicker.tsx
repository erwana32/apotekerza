import { Columns3 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/shared/ui/Button";
import { Dialog } from "@/shared/ui/Dialog";
import { Tooltip } from "@/shared/ui/Tooltip";

import type { ColumnDef } from "./useColumnVisibility";

export type ColumnPickerProps = {
  columns: ColumnDef[];
  isVisible: (id: string) => boolean;
  onToggle: (id: string) => void;
  /** Shows or hides every optional column at once. */
  onSetAll: (visible: boolean) => void;
  onReset: () => void;
};

/**
 * ColumnPicker is the table settings of a wide list: an icon at the right end
 * of the search box (`ListToolbar searchAction`) that opens a dialog. The dialog
 * lists every column in table order: a checkbox for each optional one, "Pilih
 * semua" on top (partly ticked while only some are shown), and the columns that
 * are always shown ticked and locked, so the user sees the whole table and not
 * just a part of it. A change shows at once; "Selesai" closes the dialog.
 */
export function ColumnPicker({ columns, isVisible, onToggle, onSetAll, onReset }: ColumnPickerProps) {
  const [open, setOpen] = useState(false);
  const allRef = useRef<HTMLInputElement>(null);

  const optional = columns.filter((column) => !column.locked);
  const shown = optional.filter((column) => isVisible(column.id)).length;
  const all = shown === optional.length;
  const some = shown > 0 && !all;

  // "Some" is a property the DOM only has through script, not through an attribute.
  useEffect(() => {
    if (allRef.current) {
      allRef.current.indeterminate = some;
    }
  }, [some, open]);

  const rowClass = "flex items-center gap-2 rounded-lg px-2 py-1 text-sm text-ink";

  return (
    <>
      <Tooltip content="Atur kolom tabel" side="bottom">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Atur kolom tabel"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
          className="size-9 text-ink-muted hover:text-ink md:size-6"
        >
          <Columns3 className="size-4" aria-hidden="true" />
        </Button>
      </Tooltip>
      <Dialog open={open} title="Atur kolom tabel" onClose={() => setOpen(false)}>
        <div role="group" aria-label="Kolom yang ditampilkan">
          <label className={`${rowClass} cursor-pointer border-b border-line font-semibold hover:bg-brand-pink-tint`}>
            <input
              ref={allRef}
              type="checkbox"
              className="size-4 accent-brand-green-dark"
              checked={all}
              onChange={() => onSetAll(!all)}
            />
            Pilih semua{" "}
            <span className="ml-auto text-xs font-normal text-ink-muted">
              {shown} dari {optional.length}
            </span>
          </label>
          <ul className="max-h-[50dvh] overflow-y-auto py-1">
            {columns.map((column) => (
              <li key={column.id}>
                {column.locked ? (
                  <label className={`${rowClass} text-ink-muted`}>
                    <input type="checkbox" className="size-4" checked disabled readOnly />
                    {column.label} <span className="ml-auto text-xs">selalu tampil</span>
                  </label>
                ) : (
                  <label className={`${rowClass} cursor-pointer hover:bg-brand-pink-tint`}>
                    <input
                      type="checkbox"
                      className="size-4 accent-brand-green-dark"
                      checked={isVisible(column.id)}
                      onChange={() => onToggle(column.id)}
                    />
                    {column.label}
                  </label>
                )}
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3">
          <Button variant="ghost" onClick={onReset}>
            Kembalikan bawaan
          </Button>
          <Button onClick={() => setOpen(false)}>Selesai</Button>
        </div>
      </Dialog>
    </>
  );
}
