import { cn } from "@/shared/cn";

/**
 * Classes shared by the menu items of the expanded sidebar, the icon rail, and
 * the flyout of a rail icon. The selected item is on a blue tint, with its bar,
 * icon, and label in `brand-blue-dark`, the colour of the primary buttons (the
 * developer's choice of 2026-12-02), bold, and carries a bar on its left edge,
 * so the state is never colour alone; hover is a pink tint
 * (docs/branding.md, interface rules 2 and 3).
 */
export function itemClass(isActive: boolean, size: string) {
  return cn(
    "relative flex items-center rounded-lg text-sm",
    size,
    isActive
      ? "bg-brand-blue-tint font-semibold text-brand-blue-dark before:absolute before:inset-y-1.5 before:left-0 before:w-1 before:rounded-full before:bg-brand-blue-dark"
      : "text-ink hover:bg-brand-pink-tint",
  );
}
