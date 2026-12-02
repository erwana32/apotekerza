import { Pencil } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/shared/ui/Button";

export type EditActionProps = {
  to: string;
  /** What is being changed ("Paracetamol 500 mg"); screen readers hear "Ubah Paracetamol 500 mg", sighted users see "Ubah". */
  subject?: string;
  /** The small version for a table row; without it the button is the primary action of a page header. */
  compact?: boolean;
};

/**
 * EditAction is the "Ubah" button that leads to an edit form. In a page header
 * it is the primary action; in a list row it is a small outlined button, so it
 * reads as something to press and not as a stray link. Both carry the pencil
 * icon, and the subject in the accessible name keeps each row's button
 * distinct for screen readers. The row version has a fixed width, shared with
 * `ViewAction`, so the buttons of different rows line up on both edges. Wrap it
 * in a `PermissionGate` for the write permission.
 */
export function EditAction({ to, subject, compact = false }: EditActionProps) {
  return (
    <Button
      asChild
      variant={compact ? "secondary" : "primary"}
      size={compact ? "sm" : "md"}
      className={compact ? "w-20" : undefined}
    >
      <Link to={to} aria-label={subject ? `Ubah ${subject}` : undefined}>
        <Pencil className={compact ? "size-3.5 text-brand-blue-dark" : "size-4"} aria-hidden="true" />
        Ubah
      </Link>
    </Button>
  );
}
