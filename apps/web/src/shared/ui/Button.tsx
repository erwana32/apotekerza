import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";

import { cn } from "@/shared/cn";

/**
 * The levels of emphasis (docs/design-system.md, "Buttons"):
 *  - `primary`: the one main action of a page;
 *  - `secondary`: every other action, with a border;
 *  - `ghost` (tertiary): a quiet action without a border, such as a toolbar
 *    button or a menu item;
 *  - `confirm`: the step that finishes a transaction, such as "Bayar";
 *  - `danger`: an action that ends a session or removes something, and
 *    `danger-ghost`, its quiet form for a menu item;
 *  - `link`: text inside a sentence.
 * Heights are 32 px (28 px small) with a pointer and 44 px (36 px small) below
 * 768 px, so a finger can hit them.
 */
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg text-sm whitespace-nowrap font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue-dark disabled:pointer-events-none",
  {
    variants: {
      variant: {
        // White on brand-blue-dark is 5.28:1, on -deep 7.98:1, on -night 10.69:1 (WCAG AA).
        primary: "bg-brand-blue-dark text-white hover:bg-brand-blue-deep active:bg-brand-blue-night",
        secondary: "border border-line-strong bg-surface text-ink hover:bg-brand-pink-tint active:bg-brand-pink-tint",
        danger: "bg-danger text-white hover:bg-danger-deep active:bg-danger-deep",
        confirm: "bg-brand-green-soft text-ink hover:brightness-95 active:brightness-90",
        ghost: "text-ink hover:bg-brand-pink-tint active:bg-brand-pink-tint",
        "danger-ghost": "text-danger hover:bg-danger-soft active:bg-danger-soft focus-visible:outline-danger",
        link: "text-brand-blue-dark underline-offset-4 hover:underline",
      },
      size: {
        sm: "h-9 px-2.5 md:h-7",
        md: "h-11 px-4 md:h-8",
        /** A square button that holds only an icon; give it an `aria-label`. */
        icon: "size-11 md:size-8",
        /** A full-width row of a menu: left aligned, as tall as its text needs. */
        menu: "w-full justify-start gap-3 px-3 py-1.5",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

/** What a disabled button looks like: readable, but clearly not available. */
const DISABLED_LOOK: Record<string, string> = {
  primary: "disabled:bg-disabled-bg disabled:text-disabled-text",
  secondary: "disabled:border-line disabled:bg-disabled-bg disabled:text-disabled-text",
  danger: "disabled:bg-disabled-bg disabled:text-disabled-text",
  confirm: "disabled:bg-disabled-bg disabled:text-disabled-text",
  ghost: "disabled:text-disabled-text",
  "danger-ghost": "disabled:text-disabled-text",
  link: "disabled:text-disabled-text",
};

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & {
    /** Render the single child element instead of a <button>. */
    asChild?: boolean;
    /**
     * The action is running. The button is disabled, announced as busy, and shows
     * a ring before its label. Change the label to the running form, for example
     * "Menyimpan…". The colours do not fade, so the label stays readable.
     */
    loading?: boolean;
  };

export function Button({
  className,
  variant,
  size,
  asChild = false,
  loading = false,
  type,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const Component = asChild ? Slot : "button";
  return (
    <Component
      // A plain <button> defaults to type="submit"; most buttons in a form are
      // not submitters, so default to "button" unless the caller overrides it.
      type={asChild ? type : (type ?? "button")}
      disabled={asChild ? undefined : disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        buttonVariants({ variant, size }),
        !loading && DISABLED_LOOK[variant ?? "primary"],
        loading && "cursor-progress",
        className,
      )}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading && (
            <span
              aria-hidden="true"
              className="size-4 shrink-0 animate-spin rounded-full border-2 border-current/30 border-t-current"
            />
          )}
          {children}
        </>
      )}
    </Component>
  );
}
