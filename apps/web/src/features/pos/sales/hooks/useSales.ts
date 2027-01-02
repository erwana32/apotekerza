import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { CreateSaleRequest, PreviewSaleRequest } from "@/shared/api/types";
import { api, unwrap } from "@/shared/apiClient";
import { historyKeys } from "@/shared/history/useEntityHistory";

/** Every cache key of the sale resource lives here. */
export const saleKeys = {
  all: ["pos", "sales"] as const,
  preview: (request: string) => [...saleKeys.all, "preview", request] as const,
};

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
