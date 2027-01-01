import { useContext, useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";

import { cn } from "@/shared/cn";
import { Button } from "@/shared/ui/Button";
import { useMediaQuery } from "@/shared/useMediaQuery";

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
  /** Runs on "Batal": with `cancelTo` before leaving, without it to undo the changes. */
  onCancel?: () => void;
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
 * instead. On a phone the buttons of every form are a bar at the bottom of the
 * screen (a thumb reaches them there, and the top keeps only the title and the
 * tabs). It must be placed inside the `<form>` so the save button submits it.
 */
export function FormToolbar({
  children,
  editable = true,
  dirty = false,
  pending = false,
  submitLabel = "Simpan",
  cancelTo,
  onCancel,
  className,
}: FormToolbarProps) {
  const { slot, tabsSlot, setToolbarActive, setTabsActive, setPhoneBar } = useContext(PageActionsSlotContext);
  const wide = useMediaQuery("(min-width: 768px)", true);
  const anchor = useRef<HTMLSpanElement>(null);
  const hasTabs = Boolean(children);
  // The tabs go under the title in the header, and the header (title, buttons, tabs) stays at the top.
  const tabsInHeader = hasTabs && tabsSlot !== null;
  const inHeader = editable && wide && slot !== null && (!hasTabs || tabsInHeader);
  const headerSticks = inHeader || tabsInHeader;
  const onPhone = editable && !wide;

  useEffect(() => {
    if (!headerSticks) {
      return;
    }
    setToolbarActive(true);
    return () => setToolbarActive(false);
  }, [headerSticks, setToolbarActive]);

  useEffect(() => {
    if (!tabsInHeader) {
      return;
    }
    setTabsActive(true);
    return () => setTabsActive(false);
  }, [tabsInHeader, setTabsActive]);

  // The page leaves room under its content for the bar at the bottom of a phone screen.
  useEffect(() => {
    if (!onPhone) {
      return;
    }
    setPhoneBar(true);
    return () => setPhoneBar(false);
  }, [onPhone, setPhoneBar]);

  const buttons = editable ? (
    <>
      {dirty && !pending && (
        <span role="status" className="flex items-center gap-2 text-sm text-ink-muted max-md:mr-auto">
          <span aria-hidden="true" className="size-2 rounded-full bg-brand-pink-dark" />
          Belum disimpan
        </span>
      )}
      {cancelTo && (
        <Button asChild variant="secondary">
          <Link to={cancelTo} onClick={onCancel}>
            Batal
          </Link>
        </Button>
      )}
      {!cancelTo && onCancel && (
        <Button type="button" variant="secondary" onClick={onCancel}>
          Batal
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

  // On a phone the buttons are a bar at the bottom of the screen, where a thumb reaches them.
  const phoneBarClass =
    "max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-20 max-md:border-t max-md:border-line max-md:bg-surface max-md:px-4 max-md:py-3 max-md:shadow-md";
  const buttonsBar = buttons && (
    <div className={cn("flex items-center justify-end gap-3 py-2 print:hidden", phoneBarClass)}>{buttons}</div>
  );

  if (headerSticks) {
    return (
      <>
        <span ref={anchor} hidden />
        {inHeader && createPortal(buttons, slot)}
        {tabsInHeader && createPortal(children, tabsSlot)}
        {/* Not in the title row: on a phone the buttons are the bar at the bottom of the screen. */}
        {!inHeader && buttonsBar}
      </>
    );
  }
  if (!hasTabs && !editable) {
    return null;
  }
  // No tabs on a phone: there is nothing for a top bar to hold, so only the bottom bar is drawn.
  if (!hasTabs && !wide) {
    return buttonsBar;
  }

  return (
    <div className="sticky -top-4 z-10 -mx-4 mb-4 border-b border-line bg-surface-muted px-4 print:hidden md:-top-5 md:-mx-5 md:px-5 lg:-top-6 lg:-mx-6 lg:px-6">
      <div className={cn("flex items-end justify-between gap-x-4", className)}>
        <div className="min-w-0 flex-1">{children}</div>
        {buttonsBar}
      </div>
    </div>
  );
}
