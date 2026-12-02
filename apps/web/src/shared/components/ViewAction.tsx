import { Eye } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/shared/ui/Button";

/**
 * ViewAction is the small "Lihat" button of a list row for a record the user
 * may open but not change (for example the built-in Administrator group). It is
 * the read-only sibling of `EditAction` and looks the same, with an eye icon.
 */
export function ViewAction({ to, subject }: { to: string; subject?: string }) {
  return (
    <Button asChild variant="secondary" size="sm" className="w-20">
      <Link to={to} aria-label={subject ? `Lihat ${subject}` : undefined}>
        <Eye className="size-3.5 text-brand-blue-dark" aria-hidden="true" />
        Lihat
      </Link>
    </Button>
  );
}
