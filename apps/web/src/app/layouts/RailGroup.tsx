import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { NavLink } from "react-router-dom";

import { PATHS } from "@/paths";
import { cn } from "@/shared/cn";
import type { MenuGroup } from "@/shared/menu";

import { itemClass } from "./sidebarStyles";

/** How long the flyout waits before it closes, so the pointer can cross the gap to it. */
const CLOSE_DELAY_MS = 150;

export type RailGroupProps = {
  group: MenuGroup;
  /** The open screen belongs to this group. */
  active: boolean;
};

/**
 * RailGroup is one icon of the collapsed sidebar. Pointing at it (or focusing
 * it and pressing Enter or Space, or tapping it) opens a flyout next to it with
 * the screens of the group, as in KebunPRO; a screen is chosen from there, and
 * Escape closes the flyout. The flyout is drawn in the body, outside the
 * sidebar, because the sidebar clips what leaves it while it slides.
 */
export function RailGroup({ group, active }: RailGroupProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0 });
  const trigger = useRef<HTMLButtonElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const panelId = useId();

  const show = () => {
    window.clearTimeout(timer.current);
    const box = trigger.current?.getBoundingClientRect();
    if (box) {
      setPosition({ left: box.right + 6, top: box.top });
    }
    setOpen(true);
  };
  const hideSoon = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(false), CLOSE_DELAY_MS);
  };

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <li onMouseEnter={show} onMouseLeave={hideSoon}>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-current={active ? "true" : undefined}
        // A click keeps the flyout open: pointing at the icon has opened it already, and Escape closes it.
        onClick={show}
        className={cn(itemClass(active, "size-12 justify-center"), "w-full")}
      >
        <group.icon
          className={cn("size-5", active ? "text-brand-blue-dark" : "text-ink-muted")}
          aria-hidden="true"
        />
        <span className="sr-only">{group.label}</span>
      </button>
      {open &&
        createPortal(
          <div
            id={panelId}
            role="group"
            aria-label={group.label}
            style={position}
            onMouseEnter={() => window.clearTimeout(timer.current)}
            onMouseLeave={hideSoon}
            className="fixed z-40 min-w-52 rounded-xl border border-line bg-surface p-2 shadow-md"
          >
            <p className="px-3 py-1 text-xs font-semibold tracking-wide text-ink-muted uppercase">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.path}>
                  <NavLink
                    to={item.path}
                    end={item.path === PATHS.home}
                    onClick={() => setOpen(false)}
                    className={({ isActive }) => itemClass(isActive, "px-3 py-1.5")}
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>,
          document.body,
        )}
    </li>
  );
}
