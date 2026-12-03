import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { cn } from "@/shared/cn";

export type DialogProps = {
  open: boolean;
  title: string;
  /** Called on Escape and on a click on the backdrop, unless `busy`. */
  onClose: () => void;
  /**
   * The dialog is saving. Escape and the backdrop then do nothing, so a typed
   * value is not lost and a request in flight is not abandoned.
   */
  busy?: boolean;
  /** The id of an element inside the dialog that describes it, for screen readers. */
  describedBy?: string;
  children: ReactNode;
  className?: string;
};

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Dialog is the shared modal box for short actions that must not leave the
 * page (resetting a password, for example): `role="dialog"`, `aria-modal`,
 * focus moved to the first field when it opens, kept inside while it is open
 * (Tab and Shift+Tab wrap), and returned to the control that opened it when it
 * closes. Escape or a full click (press and release) on the backdrop closes it;
 * a press that starts in the box and ends on the backdrop, such as selecting
 * text in a field, does not. The visible labels are Indonesian; the caller
 * supplies them.
 */
export function Dialog({ open, title, onClose, busy = false, describedBy, children, className }: DialogProps) {
  const panel = useRef<HTMLDivElement>(null);
  const pressedBackdrop = useRef(false);
  const titleId = useId();
  // The key handler reads the latest values without re-running the effect: a
  // re-run would move focus back to the first field on every parent render.
  const latest = useRef({ onClose, busy });
  latest.current = { onClose, busy };

  useEffect(() => {
    if (!open) {
      return;
    }
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const first = panel.current?.querySelector<HTMLElement>("input, select, textarea, button");
    first?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!latest.current.busy) {
          latest.current.onClose();
        }
        return;
      }
      if (event.key !== "Tab" || !panel.current) {
        return;
      }
      const items = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === firstItem || !panel.current.contains(active))) {
        event.preventDefault();
        lastItem.focus();
      } else if (!event.shiftKey && (active === lastItem || !panel.current.contains(active))) {
        event.preventDefault();
        firstItem.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      opener?.focus();
    };
  }, [open]);

  if (!open) {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4"
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (pressedBackdrop.current && event.target === event.currentTarget && !busy) {
          onClose();
        }
        pressedBackdrop.current = false;
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={describedBy}
        className={cn(
          "max-h-full w-full max-w-md overflow-y-auto rounded-2xl border border-line bg-surface p-5 shadow-lg",
          className,
        )}
      >
        <h2 id={titleId} className="text-base font-semibold text-ink">
          {title}
        </h2>
        <div className="mt-4">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
