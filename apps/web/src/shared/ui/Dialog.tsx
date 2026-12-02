import { useEffect, useRef, type ReactNode } from "react";

import { cn } from "@/shared/cn";

export type DialogProps = {
  open: boolean;
  title: string;
  /** Called on Escape, on a click on the backdrop, and by the close button. */
  onClose: () => void;
  children: ReactNode;
  className?: string;
};

/**
 * Dialog is the shared modal box for short actions that must not leave the
 * page (resetting a password, for example). It is a plain accessible panel:
 * `role="dialog"`, `aria-modal`, Escape and backdrop close, and focus moved to
 * the first field when it opens. The visible labels are Indonesian; the caller
 * supplies them.
 */
export function Dialog({ open, title, onClose, children, className }: DialogProps) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    const first = panel.current?.querySelector<HTMLElement>("input, select, textarea, button");
    first?.focus();
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        className={cn(
          "w-full max-w-md rounded-2xl border border-line bg-surface p-5 shadow-lg",
          className,
        )}
      >
        <h2 id="dialog-title" className="text-lg font-semibold text-ink">
          {title}
        </h2>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}
