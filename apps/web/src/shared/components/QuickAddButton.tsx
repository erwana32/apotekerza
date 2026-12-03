import { Plus } from "lucide-react";

import { Button } from "@/shared/ui/Button";
import { Tooltip } from "@/shared/ui/Tooltip";

/**
 * QuickAddButton is the "+" next to a select inside another form: it opens the
 * `MasterDialog` of the master the select offers, and the entry saved there is
 * selected afterwards (docs/design-system.md, "Small masters"). It is an icon
 * button, so its accessible name carries the whole action; the tooltip repeats it
 * for sighted users. Show it only to a user who holds the master's write
 * permission, because the backend refuses the save anyway.
 */
export function QuickAddButton({
  noun,
  onClick,
  disabled,
}: {
  /** What is added, lower case: "kategori", "satuan". */
  noun: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  const label = `Tambah ${noun} baru`;
  return (
    <Tooltip content={label} side="top">
      <Button type="button" variant="secondary" size="icon" aria-label={label} disabled={disabled} onClick={onClick}>
        <Plus className="size-4" aria-hidden="true" />
      </Button>
    </Tooltip>
  );
}
