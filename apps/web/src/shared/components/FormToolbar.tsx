import { useContext, useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";

import { cn } from "@/shared/cn";
import { Button } from "@/shared/ui/Button";

import { PageActionsSlotContext } from "./pageActionsSlot";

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
 * FormToolbar holds Simpan and Batal so they are always within reach. With tabs
 * (Produk) it is a bar that stays at the top of the window while a long form
 * scrolls: the content area is the scroller and has padding, so the bar sticks
 * at the negative of that padding to sit flush against the top bar, and bleeds
 * to the edges of the page so the form does not show through it. Without tabs it
 * has nothing to carry at its left, so its buttons move into the title row of the
 * page (`PageHeader`, through `pageActionsSlot`), which then stays at the top
 * instead. It must be placed inside the `<form>` so the save button submits it.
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
  const { slot, setToolbarActive } = useContext(PageActionsSlotContext);
  const anchor = useRef<HTMLSpanElement>(null);
  const hasTabs = Boolean(children);
  const inHeader = !hasTabs && editable && slot !== null;

  useEffect(() => {
    if (!inHeader) {
      return;
    }
    setToolbarActive(true);
    return () => setToolbarActive(false);
  }, [inHeader, setToolbarActive]);

  const buttons = editable ? (
    <>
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
      {/* In the title row the button is outside the <form> in the page, so it asks the form to submit. */}
      <Button
        type={inHeader ? "button" : "submit"}
        onClick={inHeader ? () => anchor.current?.closest("form")?.requestSubmit() : undefined}
        loading={pending}
      >
        {pending ? "Menyimpan…" : submitLabel}
      </Button>
    </>
  ) : null;

  if (inHeader) {
    return (
      <>
        <span ref={anchor} hidden />
        {createPortal(buttons, slot)}
      </>
    );
  }
  if (!hasTabs && !editable) {
    return null;
  }

  return (
    <div className="sticky -top-4 z-10 -mx-4 mb-4 border-b border-line bg-surface-muted px-4 print:hidden md:-top-5 md:-mx-5 md:px-5 lg:-top-6 lg:-mx-6 lg:px-6">
      {/* On a phone the buttons come first, above the tabs, so neither covers the other. */}
      <div className={cn("flex flex-col-reverse gap-x-4 sm:flex-row sm:items-end sm:justify-between", className)}>
        <div className="min-w-0 flex-1">{children}</div>
        {buttons && <div className="flex items-center justify-end gap-3 py-2">{buttons}</div>}
      </div>
    </div>
  );
}
