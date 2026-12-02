import { Plus } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/shared/ui/Button";

/**
 * CreateAction is the "… baru" button in the header of a list: the primary
 * action of the page, with a plus icon. A list has exactly one. Wrap it in a
 * `PermissionGate` for the write permission.
 */
export function CreateAction({ to, label }: { to: string; label: string }) {
  return (
    <Button asChild>
      <Link to={to}>
        <Plus className="size-4" aria-hidden="true" />
        {label}
      </Link>
    </Button>
  );
}
