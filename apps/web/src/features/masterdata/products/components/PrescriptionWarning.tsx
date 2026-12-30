import { TriangleAlert } from "lucide-react";

import { cn } from "@/shared/cn";

import { PRESCRIPTION_WARNING } from "../prescription";

/**
 * PrescriptionWarning marks a product that needs a prescription: an icon with the
 * words, or in a table cell (`compact`) the icon alone, with the words as its
 * accessible name and hover title. It is pink, not the amber of `warning`
 * (docs/branding.md, interface rule 2).
 */
export function PrescriptionWarning({ compact = false, className }: { compact?: boolean; className?: string }) {
  if (compact) {
    return (
      <span role="img" aria-label={PRESCRIPTION_WARNING} title={PRESCRIPTION_WARNING} className={cn("inline-flex", className)}>
        <TriangleAlert className="size-4 shrink-0 text-brand-pink-dark" aria-hidden="true" />
      </span>
    );
  }
  return (
    <p className={cn("flex items-center gap-1.5 text-xs font-medium text-brand-pink-dark", className)}>
      <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
      {PRESCRIPTION_WARNING}
    </p>
  );
}
