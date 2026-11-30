import { cn } from "@/shared/cn";

export type AppLogoProps = {
  /** Rendered edge in pixels; the mark is square, so both sides match. */
  size?: number;
  className?: string;
};

/**
 * AppLogo shows the company mark from `/brand/logo.svg`.
 *
 * The file is a build-time copy of `source/logo.svg` (scripts/copy-brand.mjs);
 * it is never redrawn or recoloured (docs/branding.md, rules 1-3). The SVG's
 * own <title> is not the company name, so the element sets the accessible name
 * "Apotek Erza" itself, as docs/branding.md requires.
 */
export function AppLogo({ size = 40, className }: AppLogoProps) {
  return (
    <img
      src="/brand/logo.svg"
      alt="Apotek Erza"
      width={size}
      height={size}
      className={cn("shrink-0", className)}
    />
  );
}
