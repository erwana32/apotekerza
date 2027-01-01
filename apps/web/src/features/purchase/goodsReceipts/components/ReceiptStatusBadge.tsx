import { Badge } from "@/shared/ui/Badge";

/** ReceiptStatusBadge names the status of a goods receipt (ADR-0010). */
export function ReceiptStatusBadge({ status }: { status: "posted" | "cancelled" }) {
  return status === "cancelled" ? (
    <Badge tone="danger">Dibatalkan</Badge>
  ) : (
    <Badge tone="success">Diposting</Badge>
  );
}
