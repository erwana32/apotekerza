import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { CreateSaleRequest, PreviewSaleRequest } from "@/shared/api/types";
import { api, unwrap } from "@/shared/apiClient";
import { historyKeys } from "@/shared/history/useEntityHistory";

/** Every cache key of the sale resource lives here. */
export const saleKeys = {
  all: ["pos", "sales"] as const,
  list: (search: string) => [...saleKeys.all, "list", search] as const,
  detail: (saleId: string) => [...saleKeys.all, "detail", saleId] as const,
  preview: (request: string) => [...saleKeys.all, "preview", request] as const,
};

/** The API serves at most 100 rows at a time; the list cuts its own pages from what is loaded. */
const PAGE_SIZE = 100;

/** useSaleList loads one cursor page at a time, newest first. */
export function useSaleList(search: string) {
  return useInfiniteQuery({
    queryKey: saleKeys.list(search),
    queryFn: async ({ pageParam }) =>
      unwrap(
        await api.GET("/api/v1/pos/sales", {
          params: { query: { limit: PAGE_SIZE, search: search.trim() || undefined, cursor: pageParam } },
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}

/** useSale loads one sale with its lines. */
export function useSale(saleId: string) {
  return useQuery({
    queryKey: saleKeys.detail(saleId),
    queryFn: async () => unwrap(await api.GET("/api/v1/pos/sales/{saleId}", { params: { path: { saleId } } })),
    enabled: Boolean(saleId),
  });
}

/**
 * useSalePreview asks the server for prices and stock of the cart. `request` is
 * the JSON of the request, or empty while the cart cannot be priced.
 */
export function useSalePreview(request: string) {
  return useQuery({
    queryKey: saleKeys.preview(request),
    queryFn: async () =>
      unwrap(await api.POST("/api/v1/pos/sales/preview", { body: JSON.parse(request) as PreviewSaleRequest })),
    enabled: request !== "",
    // Stock and prices change with every sale.
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}

/**
 * useCreateSale posts a sale. `replayed` is true when the server had already
 * posted this request (200, not 201) and ignored what was sent now.
 */
export function useCreateSale() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateSaleRequest) => {
      const result = await api.POST("/api/v1/pos/sales", { body });
      const sale = await unwrap(result);
      return { sale, replayed: result.response.status === 200 };
    },
    // After a refusal too: a price or the stock may have changed.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: saleKeys.all });
      void queryClient.invalidateQueries({ queryKey: historyKeys.all });
    },
  });
}
