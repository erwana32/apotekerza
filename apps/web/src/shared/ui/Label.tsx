import type { LabelHTMLAttributes } from "react";

import { cn } from "@/shared/cn";

export type LabelProps = LabelHTMLAttributes<HTMLLabelElement> & {
  /** Marks the field as required with a red asterisk (drawn by CSS, so the label text stays as it is). */
  required?: boolean;
};

export function Label({ className, required = false, ...props }: LabelProps) {
  return (
    <label
      className={cn(
        "text-sm font-medium text-ink",
        required && "after:ml-0.5 after:text-danger after:content-['*']",
        className,
      )}
      {...props}
    />
  );
}
