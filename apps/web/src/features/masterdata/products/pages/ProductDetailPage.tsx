import { useParams } from "react-router-dom";

import { useTaxRuleList } from "@/features/masterdata/taxRules/hooks/useTaxRules";
import { PATHS } from "@/paths";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { EditAction } from "@/shared/components/EditAction";
import { PageHeader } from "@/shared/components/PageHeader";
import { RecordMeta } from "@/shared/components/RecordMeta";
import { messageForError } from "@/shared/errorMessages";
import { HistoryPanel } from "@/shared/history/HistoryPanel";
import { Alert } from "@/shared/ui/Alert";
import { Badge } from "@/shared/ui/Badge";
import { Spinner } from "@/shared/ui/Spinner";

import { ProductForm } from "../components/ProductForm";
import { useProduct } from "../hooks/useProducts";
import { productToFormValues } from "../productFormValues";

/** ProductDetailPage is the read-only master record, its actors, and history. */
export function ProductDetailPage() {
  const { productId = "" } = useParams<{ productId: string }>();
  const query = useProduct(productId);
  const taxes = useTaxRuleList();

  if (!productId) {
    return <Alert>Produk tidak ditemukan.</Alert>;
  }
  if (query.isLoading || taxes.isLoading) {
    return <Spinner label="Memuat produk…" />;
  }
  if (query.isError) {
    return <Alert>{messageForError(query.error)}</Alert>;
  }
  if (taxes.isError) {
    return <Alert>{messageForError(taxes.error)}</Alert>;
  }
  const product = query.data;
  if (!product) {
    return <Spinner label="Memuat produk…" />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={product.name}
        back={{ to: PATHS.masterdata.products.list, label: "Produk" }}
        description={`SKU ${product.code}`}
        actions={
          <PermissionGate permission="masterdata.product.write">
            <EditAction to={PATHS.masterdata.products.edit(product.id)} />
          </PermissionGate>
        }
      />

      <RecordMeta
        createdAt={product.createdAt}
        updatedAt={product.updatedAt}
        createdBy={product.createdBy}
        updatedBy={product.updatedBy}
      >
        <Badge tone={product.isSold ? "success" : "neutral"}>
          {product.isSold ? "Dijual" : "Tidak dijual"}
        </Badge>
      </RecordMeta>

      <ProductForm
        mode="edit"
        readOnly
        taxRules={taxes.data?.items ?? []}
        defaultValues={productToFormValues(product)}
      />

      <HistoryPanel entity="product" entityId={product.id} />
    </div>
  );
}
