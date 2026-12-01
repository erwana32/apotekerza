import type { SelectHTMLAttributes } from "react";

import { cn } from "@/shared/cn";

/**
 * Select is the shared native select. Native is accessible and keyboard-safe;
 * the list toolbar uses it for client-side filters.
 */
export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "h-10 w-full rounded-md border border-line-strong bg-surface px-3 text-sm text-ink",
        "focus-visible:border-brand-blue-dark focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand-blue-dark",
        "disabled:cursor-not-allowed disabled:bg-surface-muted",
        className,
      )}
      {...props}
    />
  );
}
