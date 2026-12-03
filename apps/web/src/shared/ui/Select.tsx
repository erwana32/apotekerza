import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";

import { cn } from "@/shared/cn";

/**
 * Select is the shared native select. Native is accessible and keyboard-safe,
 * so the browser keeps its menu and keyboard behaviour; only the arrow is drawn
 * by us, because the default one sits inside a tiny box that does not match the
 * rest of the inputs (see the list toolbar). `appearance-none` hides the
 * platform arrow and the wrapper reserves room for the icon.
 *
 * `className` styles the wrapper (margin, width); the select itself fills it. A
 * `ref` reaches the select, so a caller can move focus to it.
 */
export function Select({
  className,
  children,
  ...props
}: ComponentProps<"select">) {
  return (
    <div className={cn("relative", className)}>
      <select
        className={cn(
          "h-11 w-full md:h-8 appearance-none rounded-lg border border-line-control bg-surface pr-9 pl-3 text-sm text-ink",
          "focus-visible:border-brand-blue-dark focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand-blue-dark",
          "disabled:cursor-not-allowed disabled:bg-surface-muted",
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-muted"
      />
    </div>
  );
}
