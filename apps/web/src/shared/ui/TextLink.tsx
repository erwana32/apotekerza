import type { ComponentProps } from "react";
import { Link } from "react-router-dom";

import { cn } from "@/shared/cn";

/**
 * TextLink is a link to another screen inside a table cell or a sentence: blue,
 * medium weight, underlined on hover and on keyboard focus. A link that looks
 * like a button is a `Button` with `asChild`, and the back link of a page is the
 * one in `PageHeader`.
 */
export function TextLink({ className, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn(
        "font-medium text-brand-blue-dark underline-offset-4 hover:underline focus-visible:underline",
        className,
      )}
      {...props}
    />
  );
}
