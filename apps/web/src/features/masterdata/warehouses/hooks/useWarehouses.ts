import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import type {
  CreateWarehouseRequest,
  UpdateWarehouseRequest,
  Warehouse,
} from "@/shared/api/types";
import { api, unwrap } from "@/shared/apiClient";
import { historyKeys } from "@/shared/history/useEntityHistory";
import { useAllPages } from "@/shared/list/useAllPages";

/** The API serves at most 100 rows at a time; the list cuts its own pages from what is loaded (`usePagedRows`). */
const PAGE_SIZE = 100;

/** Server-side filters of ListWarehouses. */
export type WarehouseListParams = {
  search?: string;
  isActive?: boolean;
};

/** Every cache key of the warehouse resource lives here. */
export const warehouseKeys = {
  all: ["masterdata", "warehouse"] as const,
  list: (params: WarehouseListParams) => [...warehouseKeys.all, "list", params] as const,
};

/** useWarehouseList loads one cursor page at a time with server-side search and status. */
export function useWarehouseList(params: WarehouseListParams) {
  return useInfiniteQuery({
    queryKey: warehouseKeys.list(params),
    queryFn: async ({ pageParam }) =>
      unwrap(
        await api.GET("/api/v1/ms/warehouses", {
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

/** useWarehouseOptions loads every warehouse, active or not, for a select in another form. */
export function useWarehouseOptions() {
  return useAllPages(useWarehouseList({}));
}

/** useCreateWarehouse adds a warehouse to the actor's company. */
export function useCreateWarehouse() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateWarehouseRequest) =>
      unwrap(await api.POST("/api/v1/ms/warehouses", { body })),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: warehouseKeys.all });
      void queryClient.invalidateQueries({ queryKey: historyKeys.all });
    },
  });
}

/** useUpdateWarehouse replaces the name, head, and active flag; it is deactivated, never deleted. */
export function useUpdateWarehouse() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: UpdateWarehouseRequest }): Promise<Warehouse> =>
      unwrap(
        await api.PUT("/api/v1/ms/warehouses/{warehouseId}", {
          params: { path: { warehouseId: id } },
          body,
        }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: warehouseKeys.all });
      void queryClient.invalidateQueries({ queryKey: historyKeys.all });
    },
  });
}
