import { useNavigate } from "react-router-dom";

import { useTaxRuleList } from "@/features/masterdata/taxRules/hooks/useTaxRules";
import { PATHS } from "@/paths";
import { useAuth } from "@/shared/auth/AuthProvider";
import { PageError } from "@/shared/components/PageError";
import { PageLoading } from "@/shared/components/PageLoading";
import { PageHeader } from "@/shared/components/PageHeader";
import { RecordLayout } from "@/shared/components/RecordLayout";
import { flash } from "@/shared/list/flashState";

import { ProductForm } from "../components/ProductForm";
import { useProductFormMasters } from "../hooks/useProductFormMasters";
import { useCreateProduct } from "../hooks/useProducts";
import { defaultProductFormValues, toProductRequest } from "../schemas/productFormSchema";

/** ProductCreatePage creates a product with its tiered unit set. */
export function ProductCreatePage() {
  const navigate = useNavigate();
  const taxes = useTaxRuleList();
  const masters = useProductFormMasters();
  const createProduct = useCreateProduct();
  const { user } = useAuth();

  if (taxes.isLoading || masters.isLoading) {
    return (
    <PageLoading
      title="Produk baru"
      back={{ to: PATHS.masterdata.products.list, label: "Produk" }}
      label="Memuat aturan pajak, kategori, satuan, dan rak…"
    />
  );
  }
  if (masters.isError) {
    return (
      <PageError
        title="Produk baru"
        back={{ to: PATHS.masterdata.products.list, label: "Produk" }}
        error={masters.error}
        onRetry={masters.retry}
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
    <div className="max-w-5xl">
      <PageHeader
        title="Produk baru"
        back={{ to: PATHS.masterdata.products.list, label: "Produk" }}
      />
      {/* A new product has no history, so the form uses the whole width. */}
      <RecordLayout>
        <ProductForm
          mode="create"
          cancelTo={PATHS.masterdata.products.list}
          taxRules={taxes.data?.items ?? []}
          categoryOptions={masters.categories}
          unitOptions={masters.units}
          rackOptions={masters.racks}
          quickAdd={masters.quickAdd}
          defaultValues={{ ...defaultProductFormValues, taxRuleId: taxes.data?.defaultTaxRuleId ?? "" }}
          draftKey={user ? `apotekerza.draft.product.${user.companyId}.${user.id}` : undefined}
          onSubmit={async (values) => {
            const product = await createProduct.mutateAsync(toProductRequest(values));
            navigate(PATHS.masterdata.products.list, flash(`Produk "${product.name}" disimpan.`));
          }}
        />
      </RecordLayout>
    </div>
  );
}
