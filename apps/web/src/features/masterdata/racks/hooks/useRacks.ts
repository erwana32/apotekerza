import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import type { CreateRackRequest, Rack, UpdateRackRequest } from "@/shared/api/types";
import { api, unwrap } from "@/shared/apiClient";
import { historyKeys } from "@/shared/history/useEntityHistory";
import { useAllPages } from "@/shared/list/useAllPages";

/** The API serves at most 100 rows at a time; the list cuts its own pages from what is loaded (`usePagedRows`). */
const PAGE_SIZE = 100;

/** Server-side filters of ListRacks. */
export type RackListParams = {
  search?: string;
  isActive?: boolean;
};

/** Every cache key of the rack resource lives here. */
export const rackKeys = {
  all: ["masterdata", "rack"] as const,
  list: (params: RackListParams) => [...rackKeys.all, "list", params] as const,
};

/** useRackList loads one cursor page at a time with server-side search and status. */
export function useRackList(params: RackListParams) {
  return useInfiniteQuery({
    queryKey: rackKeys.list(params),
    queryFn: async ({ pageParam }) =>
      unwrap(
        await api.GET("/api/v1/ms/racks", {
          params: {
            query: {
              limit: PAGE_SIZE,
              search: params.search?.trim() || undefined,
              isActive: params.isActive,
              cursor: pageParam,
            },
          },
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}

/** useRackOptions loads every rack, active or not, for a select in another form. */
export function useRackOptions() {
  return useAllPages(useRackList({}));
}

/** useCreateRack adds a rack to the actor's company. A rack has no warehouse column. */
export function useCreateRack() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateRackRequest) =>
      unwrap(await api.POST("/api/v1/ms/racks", { body })),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: rackKeys.all });
      void queryClient.invalidateQueries({ queryKey: historyKeys.all });
    },
  });
}

/** useUpdateRack replaces the name and active flag; it is deactivated, never deleted. */
export function useUpdateRack() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: UpdateRackRequest }): Promise<Rack> =>
      unwrap(
        await api.PUT("/api/v1/ms/racks/{rackId}", {
          params: { path: { rackId: id } },
          body,
        }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: rackKeys.all });
      void queryClient.invalidateQueries({ queryKey: historyKeys.all });
    },
  });
}
