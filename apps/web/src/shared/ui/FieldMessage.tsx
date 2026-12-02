import { CircleAlert, Info } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/shared/cn";

type FieldMessageProps = {
  /** Referenced by the field's `aria-describedby`. */
  id?: string;
  children: ReactNode;
  className?: string;
};

/**
 * FieldHint is the quiet line under a field that states a rule or a unit the
 * label cannot: an information icon and 12 px muted text (the smallest size the
 * design system allows for reading text). It is always visible, never only on
 * hover, so it reaches keyboard, touch, and screen-reader users. Keep it to one
 * short sentence; a field that needs more is split or explained in its section.
 */
export function FieldHint({ id, children, className }: FieldMessageProps) {
  return (
    <p id={id} className={cn("mt-1.5 flex items-start gap-1.5 text-xs leading-4 text-ink-muted", className)}>
      <Info className="mt-px size-3.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

/**
 * FieldError is the message of a field that failed, under that field: a warning
 * icon and the Indonesian text in the danger colour, so the problem is not
 * shown by colour alone.
 */
export function FieldError({ id, children, className }: FieldMessageProps) {
  return (
    <p id={id} className={cn("mt-1.5 flex items-start gap-1.5 text-xs leading-4 font-medium text-danger", className)}>
      <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}
