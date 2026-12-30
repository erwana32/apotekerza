import { useParams } from "react-router-dom";

import { useTaxRuleList } from "@/features/masterdata/taxRules/hooks/useTaxRules";
import { PATHS } from "@/paths";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { EditAction } from "@/shared/components/EditAction";
import { PageError } from "@/shared/components/PageError";
import { PageLoading } from "@/shared/components/PageLoading";
import { PageHeader } from "@/shared/components/PageHeader";
import { RecordLayout } from "@/shared/components/RecordLayout";
import { messageForCode } from "@/shared/errorMessages";
import { HistoryPanel } from "@/shared/history/HistoryPanel";
import { Badge } from "@/shared/ui/Badge";

import { ProductForm } from "../components/ProductForm";
import { useProduct } from "../hooks/useProducts";
import { productToFormValues } from "../productFormValues";
import { mastersFromProduct } from "../productMasters";

/** ProductDetailPage is the read-only master record, its actors, and history. */
export function ProductDetailPage() {
  const { productId = "" } = useParams<{ productId: string }>();
  const query = useProduct(productId);
  const taxes = useTaxRuleList();

  if (!productId) {
    return (
      <PageError
        title="Produk"
        back={{ to: PATHS.masterdata.products.list, label: "Produk" }}
        message={messageForCode("PRODUCT_NOT_FOUND")}
      />
    );
  }
  if (query.isLoading || taxes.isLoading) {
    return (
    <PageLoading
      title="Produk"
      back={{ to: PATHS.masterdata.products.list, label: "Produk" }}
      label="Memuat produk…"
    />
  );
  }
  if (query.isError) {
    return (
      <PageError
        title="Produk"
        back={{ to: PATHS.masterdata.products.list, label: "Produk" }}
        error={query.error}
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (taxes.isError) {
    return (
      <PageError
        title="Produk"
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
      title="Produk"
      back={{ to: PATHS.masterdata.products.list, label: "Produk" }}
      label="Memuat produk…"
    />
  );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={product.name}
        back={{ to: PATHS.masterdata.products.list, label: "Produk" }}
        actions={
          <PermissionGate permission="ms.product.write">
            <EditAction to={PATHS.masterdata.products.edit(product.id)} />
          </PermissionGate>
        }
        meta={
          <Badge tone={product.isSold ? "success" : "neutral"}>
            {product.isSold ? "Dijual" : "Tidak dijual"}
          </Badge>
        }
      />

      <RecordLayout aside={<HistoryPanel entity="product" entityId={product.id} />}>
        <ProductForm
          mode="edit"
          readOnly
          taxRules={taxes.data?.items ?? []}
          categoryOptions={mastersFromProduct(product).categories}
          unitOptions={mastersFromProduct(product).units}
          rackOptions={product.rack ? [{ id: product.rack.id, name: product.rack.name, isActive: true }] : []}
          defaultValues={productToFormValues(product)}
        />
      </RecordLayout>
    </div>
  );
}
