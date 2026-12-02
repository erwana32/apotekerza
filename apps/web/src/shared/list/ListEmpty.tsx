import type { ReactNode } from "react";

import { Button } from "@/shared/ui/Button";
import { EmptyState } from "@/shared/ui/Spinner";

export type ListEmptyProps = {
  /** What the list holds, lower case and singular, for example "produk" or "grup akses". */
  noun: string;
  /** A search or filter is active, so the list is empty because nothing matched. */
  hasFilter: boolean;
  /** Clears the search and every filter. */
  onReset: () => void;
  /** The way to add the first record, already inside its `PermissionGate`. */
  create?: ReactNode;
};

/**
 * ListEmpty is the body of a list with no rows. It tells the two causes apart:
 * with a search or filter active it says nothing matched and offers to clear it;
 * otherwise it says there are no records yet and offers to add the first one.
 */
export function ListEmpty({ noun, hasFilter, onReset, create }: ListEmptyProps) {
  if (hasFilter) {
    return (
      <EmptyState
        kind="no-match"
        hint="Ubah kata kunci atau pilih Semua pada filter."
        action={
          <Button variant="secondary" size="sm" onClick={onReset}>
            Hapus pencarian dan filter
          </Button>
        }
      >
        {`Tidak ada ${noun} yang cocok.`}
      </EmptyState>
    );
  }
  return (
    <EmptyState hint={`Tambahkan ${noun} pertama untuk mulai.`} action={create}>
      {`Belum ada ${noun}.`}
    </EmptyState>
  );
}
