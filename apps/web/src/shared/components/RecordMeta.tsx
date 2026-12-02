import type { ReactNode } from "react";

import { formatDateTime } from "@/shared/format";

type Actor = { id: string; displayName: string } | null | undefined;

export type RecordMetaProps = {
  createdAt: string;
  updatedAt: string;
  createdBy?: Actor;
  updatedBy?: Actor;
  /** Extra facts shown on the same line, for example a status badge. */
  children?: ReactNode;
};

/**
 * RecordMeta is the one-line "who and when" of a record (docs/design-system.md,
 * form view): created and last changed, each with its actor, and a status if
 * the screen has one. It replaces a card of four mostly empty rows. A change
 * that came from the system has no actor and says "Sistem".
 */
export function RecordMeta({ createdAt, updatedAt, createdBy, updatedBy, children }: RecordMetaProps) {
  return (
    <section
      aria-label="Dibuat oleh dan diubah oleh"
      className="-mt-3 mb-6 flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-ink-muted"
    >
      <p>
        Dibuat {formatDateTime(createdAt)} oleh{" "}
        <span className="font-medium text-ink">{createdBy?.displayName ?? "Sistem"}</span>
      </p>
      <p>
        Diubah {formatDateTime(updatedAt)} oleh{" "}
        <span className="font-medium text-ink">{updatedBy?.displayName ?? "Sistem"}</span>
      </p>
      {children}
    </section>
  );
}
