import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreVertical } from "lucide-react";

import { cn } from "@/shared/cn";
import { Button } from "@/shared/ui/Button";

export type RowMenuItem = {
  label: string;
  onSelect: () => void;
  /** Use `danger-ghost` only for an irreversible action; deactivation is reversible. */
  variant?: "ghost" | "danger-ghost";
};

export type RowMenuProps = {
  /** The accessible name of the button, naming the record: "Opsi untuk Paracetamol 500 mg". */
  label: string;
  /** Only the actions the user may take; an empty list renders no button at all. */
  items: RowMenuItem[];
};

const ITEM_HEIGHT = 40;
const MENU_WIDTH = 224;

/**
 * RowMenu is the "⋮" of a list row (docs/design-system.md, section 3). It draws
 * into the body: a table cell clips an ordinary popup, and this one must stay
 * inside the window. The menu supports Escape, the arrow keys and Tab, and
 * returns focus to the button when it closes. Nothing is rendered when the
 * user has none of the actions.
 */
export function RowMenu({ label, items }: RowMenuProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  // Button has no ref forward, so the wrapper locates its button for the rect and focus.
  const wrapRef = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const button = () => wrapRef.current?.querySelector<HTMLButtonElement>("button") ?? null;
  const onSelectRef = useRef(items);
  onSelectRef.current = items;

  const show = () => {
    const rect = button()?.getBoundingClientRect();
    if (rect) {
      const height = onSelectRef.current.length * ITEM_HEIGHT + 8;
      const below = rect.bottom + 4;
      const top =
        below + height > window.innerHeight ? Math.max(4, rect.top - height - 4) : below;
      const left = Math.max(8, Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8));
      setPosition({ top, left });
    }
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    button()?.focus();
  };

  useEffect(() => {
    if (!open) {
      return;
    }
    menuRef.current?.querySelector<HTMLElement>("[role='menuitem']")?.focus();
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !wrapRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key === "Tab") {
        // A menu is a temporary popup: Tab leaves it, just as it leaves a dialog.
        setOpen(false);
        return;
      }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {
        return;
      }
      event.preventDefault();
      const entries = Array.from(menuRef.current?.querySelectorAll<HTMLElement>("[role='menuitem']") ?? []);
      const at = entries.indexOf(document.activeElement as HTMLElement);
      const next =
        event.key === "ArrowDown"
          ? (at + 1) % entries.length
          : (at - 1 + entries.length) % entries.length;
      entries[next]?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  });

  if (items.length === 0) {
    return null;
  }

  return (
    <>
      <span ref={wrapRef} className="inline-flex">
        <Button
          variant="ghost"
          size="icon"
          className="size-9 md:size-7"
          aria-label={label}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => (open ? close() : show())}
        >
          <MoreVertical className="size-4 text-ink-muted" aria-hidden="true" />
        </Button>
      </span>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={label}
            style={{ top: position.top, left: position.left, width: MENU_WIDTH }}
            className="fixed z-40 rounded-lg border border-line bg-surface p-1 shadow-lg"
          >
            {items.map((item) => (
              <Button
                key={item.label}
                role="menuitem"
                variant={item.variant ?? "ghost"}
                size="menu"
                className={cn(item.variant === "danger-ghost" && "text-danger")}
                onClick={() => {
                  setOpen(false);
                  item.onSelect();
                }}
              >
                {item.label}
              </Button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
