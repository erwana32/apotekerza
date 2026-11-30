import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";

import { cn } from "@/shared/cn";

const badgeVariants = cva(
  "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
  {
    variants: {
      tone: {
        // Brand colours as text need the dark variants (>= 4.5:1 on white).
        success: "bg-brand-green/10 text-brand-green-dark",
        neutral: "bg-surface-muted text-ink-muted",
        danger: "bg-danger-soft text-danger",
        accent: "bg-brand-pink/10 text-brand-pink-dark",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>;

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
