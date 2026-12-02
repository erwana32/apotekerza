import type { ComponentProps } from "react";

import { cn } from "@/shared/cn";

export type TextareaProps = ComponentProps<"textarea"> & {
  /** Marks the control as invalid for styling and screen readers. */
  invalid?: boolean;
};

/** Textarea is the multi-line text box, for notes and descriptions (a name or a code is an `Input`). */
export function Textarea({ className, invalid = false, rows = 2, ...props }: TextareaProps) {
  return (
    <textarea
      rows={rows}
      aria-invalid={invalid || undefined}
      className={cn(
        "w-full resize-y rounded-lg border border-line-control bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted",
        "focus-visible:border-brand-blue-dark focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand-blue-dark",
        "disabled:cursor-not-allowed disabled:bg-surface-muted",
        invalid && "border-danger",
        className,
      )}
      {...props}
    />
  );
}
