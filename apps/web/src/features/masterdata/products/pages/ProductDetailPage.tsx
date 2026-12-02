import { Link, useParams } from "react-router-dom";

import { useTaxRuleList } from "@/features/masterdata/taxRules/hooks/useTaxRules";
import { PATHS } from "@/paths";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { PageHeader } from "@/shared/components/PageHeader";
import { messageForError } from "@/shared/errorMessages";
import { formatDateTime } from "@/shared/format";
import { HistoryPanel } from "@/shared/history/HistoryPanel";
import { Alert } from "@/shared/ui/Alert";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";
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
  const product = query.data;
  if (!product) {
    return <Spinner label="Memuat produk…" />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={product.name}
        description={`SKU ${product.code}`}
        actions={
          <PermissionGate permission="masterdata.product.write">
            <Button asChild>
              <Link to={PATHS.masterdata.products.edit(product.id)}>Ubah</Link>
            </Button>
          </PermissionGate>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Dibuat oleh / Diubah oleh</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-ink-muted">Dibuat</dt>
              <dd className="mt-1 text-sm text-ink">{formatDateTime(product.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Dibuat oleh</dt>
              <dd className="mt-1 text-sm text-ink">{product.createdBy?.displayName ?? "Sistem"}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Diubah</dt>
              <dd className="mt-1 text-sm text-ink">{formatDateTime(product.updatedAt)}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Diubah oleh</dt>
              <dd className="mt-1 text-sm text-ink">{product.updatedBy?.displayName ?? "Sistem"}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Status</dt>
              <dd className="mt-1">
                <Badge tone={product.isSold ? "success" : "neutral"}>
                  {product.isSold ? "Dijual" : "Tidak dijual"}
                </Badge>
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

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
