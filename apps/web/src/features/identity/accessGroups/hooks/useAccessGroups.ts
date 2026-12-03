import type { components } from "@apotekerza/api-client";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "@/shared/apiClient";

/** One page size for the access group list; the screen appends with LoadMore. */
/** The API serves at most 100 rows at a time; the list cuts its own pages from what is loaded (`usePagedRows`). */
const PAGE_SIZE = 100;

/** Every cache key of the access group resource lives here (apps/web/AGENTS.md). */
export const accessGroupKeys = {
  all: ["identity", "access-groups"] as const,
  list: (search: string) => [...accessGroupKeys.all, "list", search] as const,
  detail: (accessGroupId: string) =>
    [...accessGroupKeys.all, "detail", accessGroupId] as const,
  options: ["identity", "access-groups", "options"] as const,
};

/** The option list is one page: a pharmacy has few access groups. */
const OPTIONS_PAGE_SIZE = 100;

/**
 * useAccessGroupOptions loads the access groups for a multi-select (the user
 * form). The list endpoint caps a page at 100, which is plenty for one
 * installation.
 */
export function useAccessGroupOptions(enabled = true) {
  return useQuery({
    queryKey: accessGroupKeys.options,
    queryFn: async () =>
      (
        await unwrap(
          await api.GET("/api/v1/identity/access-groups", {
            params: { query: { limit: OPTIONS_PAGE_SIZE } },
          }),
        )
      ).items,
    enabled,
    staleTime: 60_000,
  });
}

/** useAccessGroupList loads one cursor page at a time with server-side search. */
export function useAccessGroupList(search: string) {
  return useInfiniteQuery({
    queryKey: accessGroupKeys.list(search),
    queryFn: async ({ pageParam }) =>
      unwrap(
        await api.GET("/api/v1/identity/access-groups", {
          params: {
            query: {
              limit: PAGE_SIZE,
              search: search.trim() || undefined,
              cursor: pageParam,
            },
          },
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}

/** useAccessGroup loads one group with its permission set. */
export function useAccessGroup(accessGroupId: string) {
  return useQuery({
    queryKey: accessGroupKeys.detail(accessGroupId),
    queryFn: async () =>
      unwrap(
        await api.GET("/api/v1/identity/access-groups/{accessGroupId}", {
          params: { path: { accessGroupId } },
        }),
      ),
    enabled: Boolean(accessGroupId),
  });
}

/** useCreateAccessGroup creates a group and refreshes every group list. */
export function useCreateAccessGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: components["schemas"]["CreateAccessGroupRequest"]) =>
      unwrap(await api.POST("/api/v1/identity/access-groups", { body })),
    onSuccess: (group) => {
      queryClient.setQueryData(accessGroupKeys.detail(group.id), group);
      void queryClient.invalidateQueries({ queryKey: accessGroupKeys.all });
    },
  });
}

/** useUpdateAccessGroup replaces a group's name, active flag, and permissions. */
export function useUpdateAccessGroup(accessGroupId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: components["schemas"]["UpdateAccessGroupRequest"]) =>
      unwrap(
        await api.PATCH("/api/v1/identity/access-groups/{accessGroupId}", {
          params: { path: { accessGroupId } },
          body,
        }),
      ),
    onSuccess: (group) => {
      queryClient.setQueryData(accessGroupKeys.detail(group.id), group);
      void queryClient.invalidateQueries({ queryKey: accessGroupKeys.all });
    },
  });
}
