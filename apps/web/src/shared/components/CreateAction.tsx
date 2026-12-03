import { Plus } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/shared/ui/Button";

/**
 * CreateAction is the "… baru" button in the header of a list: the primary
 * action of the page, with a plus icon. A list has exactly one primary action;
 * the empty state of the same list shows it as `secondary`. Wrap it in a
 * `PermissionGate` for the write permission.
 */
export function CreateAction({
  to,
  label,
  variant = "primary",
}: {
  to: string;
  label: string;
  variant?: "primary" | "secondary";
}) {
  return (
    <Button asChild variant={variant}>
      <Link to={to}>
        <Plus className="size-4" aria-hidden="true" />
        {label}
      </Link>
    </Button>
  );
}
