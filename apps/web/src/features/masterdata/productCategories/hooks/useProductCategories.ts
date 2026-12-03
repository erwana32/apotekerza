import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import type { CreateProductCategoryRequest, ProductCategory, UpdateProductCategoryRequest } from "@/shared/api/types";
import { api, unwrap } from "@/shared/apiClient";
import { productKeys } from "@/features/masterdata/products/hooks/useProducts";
import { historyKeys } from "@/shared/history/useEntityHistory";
import { useAllPages } from "@/shared/list/useAllPages";

/** The API serves at most 100 rows at a time; the list cuts its own pages from what is loaded (`usePagedRows`). */
const PAGE_SIZE = 100;

/** Server-side filters of ListProductCategories. */
export type ProductCategoryListParams = {
  search?: string;
  isActive?: boolean;
};

/** Every cache key of the product category resource lives here. */
export const productCategoryKeys = {
  all: ["masterdata", "productCategory"] as const,
  list: (params: ProductCategoryListParams) => [...productCategoryKeys.all, "list", params] as const,
};

/** useProductCategoryList loads one cursor page at a time with server-side search and status. */
export function useProductCategoryList(params: ProductCategoryListParams) {
  return useInfiniteQuery({
    queryKey: productCategoryKeys.list(params),
    queryFn: async ({ pageParam }) =>
      unwrap(
        await api.GET("/api/v1/ms/product-categories", {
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
 * useProductCategoryOptions loads every product category, active or not, for a select in another
 * form (the product form). The form offers the active ones plus the ones the record
 * already has. It shares its cache with the list screen when the list has no filter.
 */
export function useProductCategoryOptions() {
  return useAllPages(useProductCategoryList({}));
}

/**
 * useCreateProductCategory adds a product category. It also refreshes every select that offers the
 * master (the product form), because they share the same cache keys.
 */
export function useCreateProductCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateProductCategoryRequest) =>
      unwrap(await api.POST("/api/v1/ms/product-categories", { body })),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: productCategoryKeys.all });
      void queryClient.invalidateQueries({ queryKey: historyKeys.all });
    },
  });
}

/** useUpdateProductCategory renames a product category or sets its active flag; it is deactivated, never deleted. */
export function useUpdateProductCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: UpdateProductCategoryRequest }): Promise<ProductCategory> =>
      unwrap(
        await api.PUT("/api/v1/ms/product-categories/{productCategoryId}", {
          params: { path: { productCategoryId: id } },
          body,
        }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: productCategoryKeys.all });
      void queryClient.invalidateQueries({ queryKey: historyKeys.all });
      // A rename shows on every product that has the entry.
      void queryClient.invalidateQueries({ queryKey: productKeys.all });
    },
  });
}
