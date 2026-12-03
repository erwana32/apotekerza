import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import type { CreateUnitRequest, Unit, UpdateUnitRequest } from "@/shared/api/types";
import { api, unwrap } from "@/shared/apiClient";
import { productKeys } from "@/features/masterdata/products/hooks/useProducts";
import { historyKeys } from "@/shared/history/useEntityHistory";
import { useAllPages } from "@/shared/list/useAllPages";

/** The API serves at most 100 rows at a time; the list cuts its own pages from what is loaded (`usePagedRows`). */
const PAGE_SIZE = 100;

/** Server-side filters of ListUnits. */
export type UnitListParams = {
  search?: string;
  isActive?: boolean;
};

/** Every cache key of the unit resource lives here. */
export const unitKeys = {
  all: ["masterdata", "unit"] as const,
  list: (params: UnitListParams) => [...unitKeys.all, "list", params] as const,
};

/** useUnitList loads one cursor page at a time with server-side search and status. */
export function useUnitList(params: UnitListParams) {
  return useInfiniteQuery({
    queryKey: unitKeys.list(params),
    queryFn: async ({ pageParam }) =>
      unwrap(
        await api.GET("/api/v1/ms/units", {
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

/**
 * useUnitOptions loads every unit, active or not, for a select in another
 * form (the product form). The form offers the active ones plus the ones the record
 * already has. It shares its cache with the list screen when the list has no filter.
 */
export function useUnitOptions() {
  return useAllPages(useUnitList({}));
}

/**
 * useCreateUnit adds a unit. It also refreshes every select that offers the
 * master (the product form), because they share the same cache keys.
 */
export function useCreateUnit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateUnitRequest) =>
      unwrap(await api.POST("/api/v1/ms/units", { body })),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: unitKeys.all });
      void queryClient.invalidateQueries({ queryKey: historyKeys.all });
    },
  });
}

/** useUpdateUnit renames a unit or sets its active flag; it is deactivated, never deleted. */
export function useUpdateUnit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: UpdateUnitRequest }): Promise<Unit> =>
      unwrap(
        await api.PUT("/api/v1/ms/units/{unitId}", {
          params: { path: { unitId: id } },
          body,
        }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: unitKeys.all });
      void queryClient.invalidateQueries({ queryKey: historyKeys.all });
      // A rename shows on every product that has the entry.
      void queryClient.invalidateQueries({ queryKey: productKeys.all });
    },
  });
}
