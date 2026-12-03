import { Pencil } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { Button } from "@/shared/ui/Button";

export type EditActionProps = {
  /** Where the edit form is. Give `to` for a page, or `onClick` for a dialog, never both. */
  to?: string;
  /** Opens the edit dialog of a small master (docs/design-system.md, "Small masters"). */
  onClick?: () => void;
  /** What is being changed ("Paracetamol 500 mg"); screen readers hear "Ubah Paracetamol 500 mg", sighted users see "Ubah". */
  subject?: string;
  /** The small version for a table row; without it the button is the primary action of a page header. */
  compact?: boolean;
};

/**
 * EditAction is the "Ubah" button that leads to an edit form: a link to a page
 * (`to`) or a button that opens a dialog (`onClick`). In a page header it is the
 * primary action; in a list row it is a small outlined button, so it reads as
 * something to press and not as a stray link. Both carry the pencil icon, and
 * the subject in the accessible name keeps each row's button distinct for screen
 * readers. The row version has a fixed width, shared with `ViewAction`, so the
 * buttons of different rows line up on both edges. Wrap it in a `PermissionGate`
 * for the write permission.
 */
export function EditAction({ to, onClick, subject, compact = false }: EditActionProps) {
  const label = subject ? `Ubah ${subject}` : undefined;
  const content: ReactNode = (
    <>
      <Pencil className={compact ? "size-3.5 text-brand-blue-dark" : "size-4"} aria-hidden="true" />
      Ubah
    </>
  );
  const variant = compact ? "secondary" : "primary";
  const size = compact ? "sm" : "md";
  const className = compact ? "w-20" : undefined;

  if (to !== undefined) {
    return (
      <Button asChild variant={variant} size={size} className={className}>
        <Link to={to} aria-label={label}>
          {content}
        </Link>
      </Button>
    );
  }
  return (
    <Button variant={variant} size={size} className={className} aria-label={label} onClick={onClick}>
      {content}
    </Button>
  );
}
