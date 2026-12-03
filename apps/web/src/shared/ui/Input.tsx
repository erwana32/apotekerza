import type { ComponentProps } from "react";

import { cn } from "@/shared/cn";

export type InputProps = ComponentProps<"input"> & {
  /** Marks the control as invalid for styling and screen readers. */
  invalid?: boolean;
};

export function Input({ className, invalid = false, ...props }: InputProps) {
  return (
    <input
      aria-invalid={invalid || undefined}
      className={cn(
        "h-11 w-full md:h-8 rounded-lg border border-line-control bg-surface px-3 text-sm text-ink placeholder:text-ink-muted",
        "focus-visible:border-brand-blue-dark focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand-blue-dark",
        "disabled:cursor-not-allowed disabled:bg-surface-muted",
        invalid && "border-danger",
        className,
      )}
      {...props}
    />
  );
}
