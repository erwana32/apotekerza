import { cloneElement, useId, useState, type ReactElement } from "react";

import { cn } from "@/shared/cn";

export type TooltipProps = {
  /** One short phrase: the name of an icon button, or a definition. */
  content: string;
  /** Where the bubble appears. Default: below. */
  side?: "top" | "bottom";
  /**
   * How the bubble lines up with the element. `center` (default) is right for most; use `start` for an
   * element at the left edge of the content, where a centred bubble would slide under the sidebar.
   */
  align?: "center" | "start";
  /** The single element that the tooltip describes; it receives `aria-describedby`. */
  children: ReactElement<{ "aria-describedby"?: string }>;
  className?: string;
};

const SIDES = {
  top: "bottom-full mb-1.5",
  bottom: "top-full mt-1.5",
} as const;

/**
 * Tooltip is a short explanation that appears on hover and on keyboard focus,
 * and goes away with Escape (WCAG 1.4.13), unlike the `title` attribute, which
 * needs a mouse and cannot be styled. It never holds the only copy of something
 * the user must know: an icon button still needs its own `aria-label`, and a
 * rule the user needs to follow belongs in a `FieldHint`.
 */
export function Tooltip({ content, side = "bottom", align = "center", children, className }: TooltipProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <span
      className={cn("relative inline-flex", className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpen(false);
        }
      }}
    >
      {cloneElement(children, { "aria-describedby": id })}
      <span
        id={id}
        role="tooltip"
        hidden={!open}
        className={cn(
          "pointer-events-none absolute z-50 w-max max-w-56 rounded-md bg-ink px-2 py-1 text-xs font-normal text-white shadow-md",
          align === "start" ? "left-0" : "left-1/2 -translate-x-1/2",
          SIDES[side],
        )}
      >
        {content}
      </span>
    </span>
  );
}
