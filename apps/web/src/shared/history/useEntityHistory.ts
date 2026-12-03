import { useInfiniteQuery, useQuery } from "@tanstack/react-query";

import { api, unwrap } from "@/shared/apiClient";
import { useAuth } from "@/shared/auth/AuthProvider";

import { shortId } from "./historyFormat";

/** One page of history; the panel appends with the shared LoadMore control. */
const PAGE_SIZE = 20;

/** Every cache key of the history panel lives here. */
export const historyKeys = {
  all: ["identity", "history"] as const,
  entity: (entity: string, entityId: string) =>
    [...historyKeys.all, "entity", entity, entityId] as const,
  actor: (userId: string) => [...historyKeys.all, "actor", userId] as const,
};

/**
 * useEntityHistory loads the audit events of one record, newest first, one
 * cursor page at a time (ListAuditEvents with entity + entityId).
 */
export function useEntityHistory(entity: string, entityId: string, limit?: number) {
  return useInfiniteQuery({
    // A limited panel (the edit screens) asks for fewer events, so it has its own cache entry.
    queryKey: [...historyKeys.entity(entity, entityId), limit ?? "all"],
    queryFn: async ({ pageParam }) =>
      unwrap(
        await api.GET("/api/v1/identity/audit-events", {
          params: {
            query: {
              entity,
              entityId,
              limit: limit ?? PAGE_SIZE,
              cursor: pageParam,
            },
          },
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: Boolean(entity && entityId),
  });
}

/**
 * useActorName resolves the display name of an audit actor through GetUser.
 * The audit event carries only `actorUserId`, so the answer is cached per id
 * (many events in one history share an actor). A viewer without
 * `identity.user.read`, a deleted user, or a failing request falls back to a
 * short id: history stays readable without leaking anything.
 */
export function useActorName(userId?: string): string | null {
  const { hasPermission } = useAuth();
  const canReadUsers = hasPermission("identity.user.read");

  const query = useQuery({
    queryKey: historyKeys.actor(userId ?? ""),
    queryFn: async () =>
      unwrap(
        await api.GET("/api/v1/identity/users/{userId}", {
          params: { path: { userId: userId ?? "" } },
        }),
      ),
    enabled: Boolean(userId) && canReadUsers,
    retry: false,
    staleTime: 60_000,
  });

  if (!userId) {
    return null;
  }
  if (query.data?.displayName) {
    return query.data.displayName;
  }
  return shortId(userId);
}
