import { Eye } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/shared/ui/Button";

/**
 * ViewAction is the small "Lihat" button of a list row for a record the user
 * may open but not change (for example the built-in Administrator group, or a
 * small master without the write permission). It is the read-only sibling of
 * `EditAction` and looks the same, with an eye icon. Give `to` for a page, or
 * `onClick` for a dialog, never both.
 */
export function ViewAction({ to, onClick, subject }: { to?: string; onClick?: () => void; subject?: string }) {
  const label = subject ? `Lihat ${subject}` : undefined;
  const content = (
    <>
      <Eye className="size-3.5 text-brand-blue-dark" aria-hidden="true" />
      Lihat
    </>
  );
  if (to !== undefined) {
    return (
      <Button asChild variant="secondary" size="sm" className="w-20">
        <Link to={to} aria-label={label}>
          {content}
        </Link>
      </Button>
    );
  }
  return (
    <Button variant="secondary" size="sm" className="w-20" aria-label={label} onClick={onClick}>
      {content}
    </Button>
  );
}
