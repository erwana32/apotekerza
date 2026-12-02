import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { cn } from "@/shared/cn";
import { Button } from "@/shared/ui/Button";
import { Spinner } from "@/shared/ui/Spinner";

export type FormToolbarProps = {
  /** Left side, usually the `TabList` of the form. */
  children?: ReactNode;
  /** `false` for a read-only record: no save button, no unsaved note. */
  editable?: boolean;
  /** The form has changes that are not saved yet. */
  dirty?: boolean;
  pending?: boolean;
  submitLabel?: string;
  /** Where "Batal" goes. Without it there is no cancel button. */
  cancelTo?: string;
  /** Limits the width of the content row, for a narrow form (for example `max-w-2xl`). */
  className?: string;
};

/**
 * FormToolbar is the bar that stays at the top of the window while a long form
 * scrolls, so Simpan and Batal are always within reach. The content area is the
 * scroller and has padding, so the bar sticks at the negative of that padding to
 * sit flush against the top bar (docs/design-system.md,
 * form view). It bleeds to the edges of the page so the form does not show
 * through it, and it must be placed inside the `<form>` so the save button
 * submits it.
 */
export function FormToolbar({
  children,
  editable = true,
  dirty = false,
  pending = false,
  submitLabel = "Simpan",
  cancelTo,
  className,
}: FormToolbarProps) {
  return (
    <div className="sticky -top-4 z-10 -mx-4 mb-6 border-b border-line bg-surface-muted px-4 print:hidden md:-top-6 md:-mx-6 md:px-6 lg:-top-8 lg:-mx-8 lg:px-8">
      {/* On a phone the buttons come first, above the tabs, so neither covers the other. */}
      <div className={cn("flex flex-col-reverse gap-x-4 sm:flex-row sm:items-end sm:justify-between", className)}>
        <div className="min-w-0 flex-1">{children}</div>
        {editable && (
          <div className="flex items-center justify-end gap-3 py-2">
            {dirty && !pending && (
              <span role="status" className="flex items-center gap-2 text-sm text-ink-muted">
                <span aria-hidden="true" className="size-2 rounded-full bg-brand-pink-dark" />
                Belum disimpan
              </span>
            )}
            {cancelTo && (
              <Button asChild variant="secondary">
                <Link to={cancelTo}>Batal</Link>
              </Button>
            )}
            <Button type="submit" disabled={pending}>
              {pending ? <Spinner label="Menyimpan…" /> : submitLabel}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
