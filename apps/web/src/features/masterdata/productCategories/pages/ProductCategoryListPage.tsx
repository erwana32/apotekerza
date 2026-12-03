import { MasterListPage, type MasterCopy } from "@/shared/list/MasterListPage";
import type { ProductCategory } from "@/shared/api/types";

import {
  useCreateProductCategory,
  useProductCategoryList,
  useUpdateProductCategory,
} from "../hooks/useProductCategories";

const copy: MasterCopy = {
  title: "Kategori produk",
  noun: "kategori produk",
  hintNoun: "kategori",
  createLabel: "Kategori produk baru",
  writePermission: "ms.category.write",
  historyEntity: "product_category",
  nameTakenCode: "PRODUCT_CATEGORY_NAME_TAKEN",
  csvFile: "kategori-produk.csv",
};

/**
 * ProductCategoryListPage is the list of product categories. Create and edit are
 * the shared master dialog (docs/modules/masterdata.md, "Kategori produk dan
 * Satuan"): a category is only a name and an active flag.
 */
export function ProductCategoryListPage() {
  return (
    <MasterListPage<ProductCategory>
      copy={copy}
      useList={useProductCategoryList}
      useCreate={useCreateProductCategory}
      useUpdate={useUpdateProductCategory}
    />
  );
}
