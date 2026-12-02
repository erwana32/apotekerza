import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";

import { cn } from "@/shared/cn";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg text-sm whitespace-nowrap font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue-dark disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        // White on brand-blue-dark is 5.28:1, on -deep 7.98:1, on -night 10.69:1 (WCAG AA).
        primary: "bg-brand-blue-dark text-white hover:bg-brand-blue-deep active:bg-brand-blue-night",
        secondary: "border border-line-strong bg-surface text-ink hover:bg-brand-pink-tint active:bg-brand-pink-tint",
        danger: "bg-danger text-white hover:bg-danger-deep active:bg-danger-deep",
        ghost: "text-ink hover:bg-brand-pink-tint",
        link: "text-brand-blue-dark underline-offset-4 hover:underline",
      },
      size: {
        sm: "h-7 px-2.5",
        md: "h-9 px-4",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & {
    /** Render the single child element instead of a <button>. */
    asChild?: boolean;
  };

export function Button({ className, variant, size, asChild = false, type, ...props }: ButtonProps) {
  const Component = asChild ? Slot : "button";
  return (
    <Component
      // A plain <button> defaults to type="submit"; most buttons in a form are
      // not submitters, so default to "button" unless the caller overrides it.
      type={asChild ? type : (type ?? "button")}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
