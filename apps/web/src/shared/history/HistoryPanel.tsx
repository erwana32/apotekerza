import type { components } from "@apotekerza/api-client";

import { useAuth } from "@/shared/auth/AuthProvider";
import { messageForError } from "@/shared/errorMessages";
import { formatDateTime } from "@/shared/format";
import { LoadMore } from "@/shared/list/LoadMore";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";
import { EmptyState, Spinner } from "@/shared/ui/Spinner";

import { actionLabel, fieldLabel, formatFieldChange } from "./historyFormat";
import { useActorName, useEntityHistory } from "./useEntityHistory";

type AuditEvent = components["schemas"]["AuditEvent"];

export type HistoryPanelProps = {
  /** Audit entity name, e.g. `user` or `access_group`. */
  entity: string;
  /** The record whose history is shown. */
  entityId: string;
  /** Group id -> name lookup, when the page already loaded the groups. */
  groupNames?: Record<string, string>;
  /**
   * Show only the latest `limit` changes, without "Muat lebih banyak" (the edit
   * screens use it: the whole trail will be in the activity log, not on a form).
   * Without it the panel shows every change, a page at a time.
   */
  limit?: number;
  /**
   * On an edit screen, where the panel shows only the latest five entries: what
   * to do when "Lihat semua" is chosen. The whole trail is then shown in a
   * dialog. Without it there is no link.
   */
  onShowAll?: () => void;
};

/**
 * HistoryPanel is the reusable per-record history of ADR-0010. It reads the
 * audit trail for one `(entity, entityId)` and shows who did what and when.
 *
 * A viewer without `id.audit.read` does not see the panel at all; the
 * backend enforces the same permission on ListAuditEvents.
 */
export function HistoryPanel(props: HistoryPanelProps) {
  const { hasPermission } = useAuth();
  if (!hasPermission("id.audit.read")) {
    return null;
  }
  return <HistoryPanelContent {...props} />;
}

function HistoryPanelContent({ entity, entityId, groupNames, limit, onShowAll }: HistoryPanelProps) {
  const query = useEntityHistory(entity, entityId, limit);
  const all = query.data?.pages.flatMap((page) => page.items) ?? [];
  const events = limit ? all.slice(0, limit) : all;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{limit ? "Riwayat terakhir" : "Riwayat"}</CardTitle>
      </CardHeader>
      <CardContent>
        {query.isLoading ? (
          <Spinner label="Memuat riwayat…" />
        ) : query.isError ? (
          <Alert>{messageForError(query.error)}</Alert>
        ) : events.length === 0 ? (
          <EmptyState>Belum ada riwayat untuk data ini.</EmptyState>
        ) : (
          <ol className="space-y-4">
            {events.map((event) => (
              <HistoryEntry key={event.id} event={event} groupNames={groupNames} />
            ))}
          </ol>
        )}

        {!limit && (
          <LoadMore
            hasMore={Boolean(query.hasNextPage)}
            isLoading={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          />
        )}
        {limit && onShowAll && events.length > 0 && (
          <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={onShowAll}>
            Lihat semua
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

function HistoryEntry({
  event,
  groupNames,
}: {
  event: AuditEvent;
  groupNames?: Record<string, string>;
}) {
  const actorName = useActorName(event.actorUserId);
  const changes = Object.entries(event.changes ?? {});

  return (
    <li className="border-l-2 border-line pl-3">
      <p className="text-sm text-ink">
        <span className="font-medium">{actionLabel(event.action)}</span>
        <span className="text-ink-muted"> · {formatDateTime(event.createdAt)}</span>
      </p>
      <p className="text-xs text-ink-muted">oleh {actorName ?? "Sistem"}</p>
      {changes.length > 0 && (
        <ul className="mt-1 space-y-1 text-sm text-ink">
          {changes.map(([field, change]) => (
            <li key={field}>
              <span className="text-ink-muted">{fieldLabel(field)}: </span>
              {formatFieldChange(field, change, groupNames)}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
