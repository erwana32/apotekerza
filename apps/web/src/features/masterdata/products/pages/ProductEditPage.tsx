import { useNavigate, useParams } from "react-router-dom";

import { useTaxRuleList } from "@/features/masterdata/taxRules/hooks/useTaxRules";
import { PATHS } from "@/paths";
import { PageError } from "@/shared/components/PageError";
import { PageLoading } from "@/shared/components/PageLoading";
import { PageHeader } from "@/shared/components/PageHeader";
import { RecordMeta } from "@/shared/components/RecordMeta";
import { messageForCode } from "@/shared/errorMessages";
import { flash } from "@/shared/list/flashState";
import { HistoryPanel } from "@/shared/history/HistoryPanel";

import { ProductForm } from "../components/ProductForm";
import { useProduct, useUpdateProduct } from "../hooks/useProducts";
import { productToFormValues } from "../productFormValues";
import { toProductRequest } from "../schemas/productFormSchema";

/** ProductEditPage replaces the editable fields and the whole unit set. */
export function ProductEditPage() {
  const { productId = "" } = useParams<{ productId: string }>();
  const navigate = useNavigate();
  const query = useProduct(productId);
  const taxes = useTaxRuleList();
  const updateProduct = useUpdateProduct(productId);

  if (!productId) {
    return (
      <PageError
        title="Ubah produk"
        back={{ to: PATHS.masterdata.products.list, label: "Produk" }}
        message={messageForCode("PRODUCT_NOT_FOUND")}
      />
    );
  }
  if (query.isLoading || taxes.isLoading) {
    return (
    <PageLoading
      title="Ubah produk"
      back={{ to: PATHS.masterdata.products.list, label: "Produk" }}
      label="Memuat produk…"
    />
  );
  }
  if (query.isError) {
    return (
      <PageError
        title="Ubah produk"
        back={{ to: PATHS.masterdata.products.list, label: "Produk" }}
        error={query.error}
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (taxes.isError) {
    return (
      <PageError
        title="Ubah produk"
        back={{ to: PATHS.masterdata.products.list, label: "Produk" }}
        error={taxes.error}
        onRetry={() => void taxes.refetch()}
      />
    );
  }
  const product = query.data;
  if (!product) {
    return (
    <PageLoading
      title="Ubah produk"
      back={{ to: PATHS.masterdata.products.list, label: "Produk" }}
      label="Memuat produk…"
    />
  );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Ubah ${product.name}`}
        back={{ to: PATHS.masterdata.products.list, label: "Produk" }}
        meta={
          <RecordMeta
            createdAt={product.createdAt}
            updatedAt={product.updatedAt}
            createdBy={product.createdBy}
            updatedBy={product.updatedBy}
          />
        }
      />
      <ProductForm
        mode="edit"
        cancelTo={PATHS.masterdata.products.list}
        taxRules={taxes.data?.items ?? []}
        defaultValues={productToFormValues(product)}
        onSubmit={async (values) => {
          const updated = await updateProduct.mutateAsync(toProductRequest(values));
          navigate(PATHS.masterdata.products.list, flash(`Perubahan produk "${updated.name}" disimpan.`));
        }}
      />
      <HistoryPanel entity="product" entityId={product.id} />
    </div>
  );
}
