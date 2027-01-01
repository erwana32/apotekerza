import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { PreviewGoodsReceiptRequest, ReceiveGoodsRequest } from "@/shared/api/types";
import { api, unwrap } from "@/shared/apiClient";
import { historyKeys } from "@/shared/history/useEntityHistory";

/** The API serves at most 100 rows at a time; the list cuts its own pages from what is loaded (`usePagedRows`). */
const PAGE_SIZE = 100;

/** Server-side filters of ListGoodsReceipts. */
export type GoodsReceiptListParams = {
  search?: string;
  supplierId?: string;
};

/** Every cache key of the goods receipt resource lives here. */
export const goodsReceiptKeys = {
  all: ["purchase", "goodsReceipts"] as const,
  list: (params: GoodsReceiptListParams) => [...goodsReceiptKeys.all, "list", params] as const,
  detail: (goodsReceiptId: string) => [...goodsReceiptKeys.all, "detail", goodsReceiptId] as const,
};

/** useGoodsReceiptList loads one cursor page at a time, newest first. */
export function useGoodsReceiptList(params: GoodsReceiptListParams) {
  return useInfiniteQuery({
    queryKey: goodsReceiptKeys.list(params),
    queryFn: async ({ pageParam }) =>
      unwrap(
        await api.GET("/api/v1/purchase/goods-receipts", {
          params: {
            query: {
              limit: PAGE_SIZE,
              search: params.search?.trim() || undefined,
              supplierId: params.supplierId,
              cursor: pageParam,
            },
          },
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}

/** useGoodsReceipt loads one receipt with its lines. */
export function useGoodsReceipt(goodsReceiptId: string) {
  return useQuery({
    queryKey: goodsReceiptKeys.detail(goodsReceiptId),
    queryFn: async () =>
      unwrap(
        await api.GET("/api/v1/purchase/goods-receipts/{goodsReceiptId}", {
          params: { path: { goodsReceiptId } },
        }),
      ),
    enabled: Boolean(goodsReceiptId),
  });
}

/**
 * useReceiveGoods posts a receipt. `replayed` is true when the server had
 * already posted this request (200, not 201) and ignored what was sent now.
 */
export function useReceiveGoods() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: ReceiveGoodsRequest) => {
      const result = await api.POST("/api/v1/purchase/goods-receipts", { body });
      const receipt = await unwrap(result);
      return { receipt, replayed: result.response.status === 200 };
    },
    onSuccess: ({ receipt }) => {
      queryClient.setQueryData(goodsReceiptKeys.detail(receipt.id), receipt);
      void queryClient.invalidateQueries({ queryKey: goodsReceiptKeys.all });
      void queryClient.invalidateQueries({ queryKey: historyKeys.all });
    },
  });
}

/**
 * useCancelGoodsReceipt cancels a posted receipt. The cache is refreshed after a
 * failure too: someone else may have cancelled it.
 */
export function useCancelGoodsReceipt(goodsReceiptId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (reason: string) =>
      unwrap(
        await api.POST("/api/v1/purchase/goods-receipts/{goodsReceiptId}/cancel", {
          params: { path: { goodsReceiptId } },
          body: { reason },
        }),
      ),
    // Returned, so the caller waits until the screen shows the new status.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: goodsReceiptKeys.all }),
        queryClient.invalidateQueries({ queryKey: historyKeys.all }),
      ]),
  });
}

const previewReceipt = async (body: PreviewGoodsReceiptRequest) =>
  unwrap(await api.POST("/api/v1/purchase/goods-receipts/preview", { body }));

/**
 * useReceiptPreview asks the server for the amounts of the receipt being typed.
 * `request` is the JSON of the request, or empty while a line is incomplete.
 */
export function useReceiptPreview(request: string) {
  return useQuery({
    queryKey: [...goodsReceiptKeys.all, "preview", request],
    queryFn: () => previewReceipt(JSON.parse(request) as PreviewGoodsReceiptRequest),
    enabled: request !== "",
    retry: false,
  });
}

/** usePreviewNow computes the amounts of exactly what is about to be saved. */
export function usePreviewNow() {
  return useMutation({ mutationFn: previewReceipt });
}
