import { Button } from "@/shared/ui/Button";

/**
 * PrintButton triggers browser print. The print stylesheet in `index.css` hides
 * the navigation and toolbar, so only the list content reaches the paper.
 */
export function PrintButton({ label = "Cetak" }: { label?: string }) {
  return (
    <Button variant="secondary" className="print:hidden" onClick={() => window.print()}>
      {label}
    </Button>
  );
}
