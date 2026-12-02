import { Columns3 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/shared/ui/Button";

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
 * ColumnPicker is the "Kolom" menu of a wide list. It lists every column of the
 * list in table order: a checkbox for each optional one, "Pilih semua" on top
 * (partly ticked while only some are shown), and the columns that are always
 * shown ticked and locked, so the user sees the whole table and not just a
 * part of it. It closes with Escape or a click outside.
 */
export function ColumnPicker({ columns, isVisible, onToggle, onSetAll, onReset }: ColumnPickerProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const allRef = useRef<HTMLInputElement>(null);
  const panelId = useId();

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

  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const rowClass = "flex items-center gap-2 rounded-lg px-2 py-1 text-sm text-ink";

  return (
    <div ref={rootRef} className="relative print:hidden">
      <Button
        variant="secondary"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((current) => !current)}
      >
        <Columns3 className="size-4" aria-hidden="true" />
        Kolom
      </Button>
      {open && (
        <div
          id={panelId}
          role="group"
          aria-label="Kolom yang ditampilkan"
          className="absolute right-0 z-20 mt-2 w-64 rounded-xl border border-line bg-surface p-2 shadow-md"
        >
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
          <ul className="max-h-[calc(100dvh-16rem)] overflow-y-auto py-1">
            {columns.map((column) => (
              <li key={column.id}>
                {column.locked ? (
                  <label className={`${rowClass} text-ink-muted`}>
                    <input type="checkbox" className="size-4" checked disabled readOnly />
                    {column.label}{" "}
                    <span className="ml-auto text-xs">selalu tampil</span>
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
          <div className="border-t border-line pt-1">
            <Button variant="ghost" size="sm" className="w-full" onClick={onReset}>
              Kembalikan bawaan
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
