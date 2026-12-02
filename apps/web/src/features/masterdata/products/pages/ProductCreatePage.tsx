import { useNavigate } from "react-router-dom";

import { useTaxRuleList } from "@/features/masterdata/taxRules/hooks/useTaxRules";
import { PATHS } from "@/paths";
import { PageError } from "@/shared/components/PageError";
import { PageLoading } from "@/shared/components/PageLoading";
import { PageHeader } from "@/shared/components/PageHeader";
import { flash } from "@/shared/list/flashState";

import { ProductForm } from "../components/ProductForm";
import { useCreateProduct } from "../hooks/useProducts";
import { defaultProductFormValues, toProductRequest } from "../schemas/productFormSchema";

/** ProductCreatePage creates a product with its tiered unit set. */
export function ProductCreatePage() {
  const navigate = useNavigate();
  const taxes = useTaxRuleList();
  const createProduct = useCreateProduct();

  if (taxes.isLoading) {
    return (
    <PageLoading
      title="Produk baru"
      back={{ to: PATHS.masterdata.products.list, label: "Produk" }}
      label="Memuat aturan pajak…"
    />
  );
  }
  if (taxes.isError) {
    return (
      <PageError
        title="Produk baru"
        back={{ to: PATHS.masterdata.products.list, label: "Produk" }}
        error={taxes.error}
        onRetry={() => void taxes.refetch()}
      />
    );
  }

  return (
    <div>
      <PageHeader
        title="Produk baru"
        back={{ to: PATHS.masterdata.products.list, label: "Produk" }}
        description="Isi nama, satuan, dan harga. Yang bertanda * wajib diisi."
      />
      <ProductForm
        mode="create"
        cancelTo={PATHS.masterdata.products.list}
        taxRules={taxes.data?.items ?? []}
        defaultValues={defaultProductFormValues}
        onSubmit={async (values) => {
          const product = await createProduct.mutateAsync(toProductRequest(values));
          navigate(PATHS.masterdata.products.list, flash(`Produk "${product.name}" disimpan.`));
        }}
      />
    </div>
  );
}
