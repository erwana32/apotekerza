import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type {
  CreateProductRequest,
  DrugClass,
  Product,
  ProductType,
  UpdateProductRequest,
} from "@/shared/api/types";
import { api, unwrap } from "@/shared/apiClient";
import { historyKeys } from "@/shared/history/useEntityHistory";

import { productToFormValues } from "../productFormValues";
import type { SkuSearchPage } from "../resolveSkuCollision";
import { toProductRequest } from "../schemas/productFormSchema";

/** One page size for the product list; the screen appends with LoadMore. */
/** The API serves at most 100 rows at a time; the list cuts its own pages from what is loaded (`usePagedRows`). */
const PAGE_SIZE = 100;

/** Server-side filters of ListProducts; an absent filter means no filter. */
export type ProductListParams = {
  search?: string;
  productType?: ProductType;
  drugClass?: DrugClass;
  isSold?: boolean;
  /** Only the products that have this category. */
  categoryId?: string;
  /** Only the products that have this rack. */
  rackId?: string;
  /** Absent means by SKU. */
  sort?: "name" | "sellingPrice" | "referenceCost";
  order?: "asc" | "desc";
  /** Inclusive price ranges as API decimal strings; the selling price is the smallest unit's. */
  minSellingPrice?: string;
  maxSellingPrice?: string;
  minReferenceCost?: string;
  maxReferenceCost?: string;
};

/** Every cache key of the product resource lives here (apps/web/AGENTS.md). */
export const productKeys = {
  all: ["masterdata", "products"] as const,
  list: (params: ProductListParams) => [...productKeys.all, "list", params] as const,
  detail: (productId: string) => [...productKeys.all, "detail", productId] as const,
};

/**
 * searchProductCodes is the generated-client adapter for the SKU collision
 * resolver. ListProducts search matches the SKU, and pages follow nextCursor.
 */
export async function searchProductCodes(search: string, cursor?: string): Promise<SkuSearchPage> {
  const page = await unwrap(
    await api.GET("/api/v1/ms/products", {
      params: { query: { search, limit: 100, cursor } },
    }),
  );
  return { codes: page.items.map((product) => product.code), nextCursor: page.nextCursor };
}

/**
 * useProductList loads one cursor page at a time. `search` matches the name,
 * SKU, barcode, manufacturer, or active ingredient (ListProducts in
 * api/openapi.yaml); the other filters are sent to the server too.
 */
export function useProductList(params: ProductListParams) {
  return useInfiniteQuery({
    queryKey: productKeys.list(params),
    queryFn: async ({ pageParam }) =>
      unwrap(
        await api.GET("/api/v1/ms/products", {
          params: {
            query: {
              limit: PAGE_SIZE,
              search: params.search?.trim() || undefined,
              productType: params.productType,
              drugClass: params.drugClass,
              isSold: params.isSold,
              categoryId: params.categoryId,
              rackId: params.rackId,
              sort: params.sort,
              order: params.order,
              minSellingPrice: params.minSellingPrice,
              maxSellingPrice: params.maxSellingPrice,
              minReferenceCost: params.minReferenceCost,
              maxReferenceCost: params.maxReferenceCost,
              cursor: pageParam,
            },
          },
        }),
      ),
    initialPageParam: undefined as string | undefined,
    // A new sort, filter, or search keeps the rows on screen until the answer arrives, instead of a spinner.
    placeholderData: keepPreviousData,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}

/** useProduct loads one product with its tiered units. */
export function useProduct(productId: string) {
  return useQuery({
    queryKey: productKeys.detail(productId),
    queryFn: async () =>
      unwrap(
        await api.GET("/api/v1/ms/products/{productId}", {
          params: { path: { productId } },
        }),
      ),
    enabled: Boolean(productId),
  });
}

/** useCreateProduct creates the product and its whole unit set in one call. */
export function useCreateProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateProductRequest) =>
      unwrap(await api.POST("/api/v1/ms/products", { body })),
    onSuccess: (product: Product) => {
      queryClient.setQueryData(productKeys.detail(product.id), product);
      void queryClient.invalidateQueries({ queryKey: productKeys.all });
      void queryClient.invalidateQueries({ queryKey: historyKeys.all });
    },
  });
}

/**
 * useSetProductSold deactivates or reactivates a product from a list row. It reads
 * the product again before the PUT, so a row that was changed since the list was
 * loaded cannot overwrite that edit: only `isSold` differs in the saved body.
 * There is no delete endpoint, and records are never deleted (ADR-0010).
 */
export function useSetProductSold() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ productId, isSold }: { productId: string; isSold: boolean }) => {
      const current = await unwrap(
        await api.GET("/api/v1/ms/products/{productId}", { params: { path: { productId } } }),
      );
      const body = { ...toProductRequest(productToFormValues(current)), isSold };
      return unwrap(
        await api.PUT("/api/v1/ms/products/{productId}", { params: { path: { productId } }, body }),
      );
    },
    onSuccess: (product: Product) => {
      queryClient.setQueryData(productKeys.detail(product.id), product);
      void queryClient.invalidateQueries({ queryKey: productKeys.all });
      void queryClient.invalidateQueries({ queryKey: historyKeys.all });
    },
  });
}

/** useUpdateProduct replaces the editable fields and the unit set. */
export function useUpdateProduct(productId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: UpdateProductRequest) =>
      unwrap(
        await api.PUT("/api/v1/ms/products/{productId}", {
          params: { path: { productId } },
          body,
        }),
      ),
    onSuccess: (product: Product) => {
      queryClient.setQueryData(productKeys.detail(product.id), product);
      void queryClient.invalidateQueries({ queryKey: productKeys.all });
      void queryClient.invalidateQueries({ queryKey: historyKeys.all });
    },
  });
}
