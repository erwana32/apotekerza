import { useCallback, useState } from "react";

export type ColumnDef = {
  id: string;
  label: string;
  /** Shown until the user chooses otherwise. */
  defaultVisible: boolean;
  /** Always shown and not offered in the picker, for example the name and the actions. */
  locked?: boolean;
};

function readStored(key: string): string[] | null {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) && parsed.every((item) => typeof item === "string")
      ? parsed
      : null;
  } catch {
    // Storage can be blocked or hold something else; fall back to the defaults.
    return null;
  }
}

function writeStored(key: string, ids: string[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // The choice then lasts only until the page is closed; the list still works.
  }
}

/**
 * useColumnVisibility remembers which optional columns of a list the user wants
 * on screen (per browser, under `storageKey`). Locked columns are always
 * visible. The remembered ids are checked against `columns`, so a column that
 * was renamed or removed in a later version cannot leave a ghost choice behind.
 * CSV export is not affected: it always carries every column.
 */
export function useColumnVisibility(storageKey: string, columns: ColumnDef[]) {
  const known = new Set(columns.map((column) => column.id));
  const [visible, setVisible] = useState<string[]>(() => {
    const stored = readStored(storageKey);
    return stored
      ? stored.filter((id) => known.has(id))
      : columns.filter((column) => column.defaultVisible).map((column) => column.id);
  });

  const isVisible = (id: string) =>
    columns.find((column) => column.id === id)?.locked === true || visible.includes(id);

  const toggle = useCallback(
    (id: string) => {
      setVisible((current) => {
        const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
        writeStored(storageKey, next);
        return next;
      });
    },
    [storageKey],
  );

  /** Shows (`true`) or hides (`false`) every column that is not locked. */
  const setAll = (visible: boolean) => {
    const next = visible
      ? columns.filter((column) => !column.locked).map((column) => column.id)
      : [];
    writeStored(storageKey, next);
    setVisible(next);
  };

  const reset = () => {
    const defaults = columns.filter((column) => column.defaultVisible).map((column) => column.id);
    writeStored(storageKey, defaults);
    setVisible(defaults);
  };

  return { isVisible, toggle, setAll, reset };
}
