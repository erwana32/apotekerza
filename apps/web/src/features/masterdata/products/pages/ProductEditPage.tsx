import { useNavigate, useParams } from "react-router-dom";

import { useTaxRuleList } from "@/features/masterdata/taxRules/hooks/useTaxRules";
import { PATHS } from "@/paths";
import { PageHeader } from "@/shared/components/PageHeader";
import { messageForError } from "@/shared/errorMessages";
import { formatDateTime } from "@/shared/format";
import { HistoryPanel } from "@/shared/history/HistoryPanel";
import { Alert } from "@/shared/ui/Alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";
import { Spinner } from "@/shared/ui/Spinner";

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
      <PageHeader title={`Ubah ${product.name}`} description="Perubahan satuan dan harga disimpan bersamaan." />
      <ProductForm
        mode="edit"
        taxRules={taxes.data?.items ?? []}
        defaultValues={productToFormValues(product)}
        onSubmit={async (values) => {
          const updated = await updateProduct.mutateAsync(toProductRequest(values));
          navigate(PATHS.masterdata.products.detail(updated.id));
        }}
      />
      <Card>
        <CardHeader>
          <CardTitle>Dibuat oleh / Diubah oleh</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-ink">
          Dibuat {formatDateTime(product.createdAt)} oleh {product.createdBy?.displayName ?? "Sistem"};
          diubah {formatDateTime(product.updatedAt)} oleh {product.updatedBy?.displayName ?? "Sistem"}.
        </CardContent>
      </Card>
      <HistoryPanel entity="product" entityId={product.id} />
    </div>
  );
}
