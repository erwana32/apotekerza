import { Plus } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/shared/ui/Button";

/**
 * CreateAction is the "… baru" button in the header of a list: the primary
 * action of the page, with a plus icon. A list has exactly one primary action;
 * the empty state of the same list shows it as `secondary`. It is a link to the
 * create page (`to`) or a button that opens the create dialog of a small master
 * (`onClick`), never both. Wrap it in a `PermissionGate` for the write
 * permission.
 */
export function CreateAction({
  to,
  onClick,
  label,
  variant = "primary",
}: {
  to?: string;
  onClick?: () => void;
  label: string;
  variant?: "primary" | "secondary";
}) {
  const content = (
    <>
      <Plus className="size-4" aria-hidden="true" />
      {label}
    </>
  );
  if (to !== undefined) {
    return (
      <Button asChild variant={variant}>
        <Link to={to}>{content}</Link>
      </Button>
    );
  }
  return (
    <Button variant={variant} onClick={onClick}>
      {content}
    </Button>
  );
}
