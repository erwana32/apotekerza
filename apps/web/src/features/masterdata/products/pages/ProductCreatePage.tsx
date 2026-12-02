import { useNavigate } from "react-router-dom";

import { useTaxRuleList } from "@/features/masterdata/taxRules/hooks/useTaxRules";
import { PATHS } from "@/paths";
import { PageHeader } from "@/shared/components/PageHeader";
import { messageForError } from "@/shared/errorMessages";
import { Alert } from "@/shared/ui/Alert";
import { Spinner } from "@/shared/ui/Spinner";

import { ProductForm } from "../components/ProductForm";
import { useCreateProduct } from "../hooks/useProducts";
import { defaultProductFormValues, toProductRequest } from "../schemas/productFormSchema";

/** ProductCreatePage creates a product with its tiered unit set. */
export function ProductCreatePage() {
  const navigate = useNavigate();
  const taxes = useTaxRuleList();
  const createProduct = useCreateProduct();

  if (taxes.isLoading) {
    return <Spinner label="Memuat aturan pajak…" />;
  }
  if (taxes.isError) {
    return <Alert>{messageForError(taxes.error)}</Alert>;
  }

  return (
    <div>
      <PageHeader
        title="Produk baru"
        description="Isi informasi dasar dan satuan. Satuan terkecil menyimpan stok dan harga pokok."
      />
      <ProductForm
        mode="create"
        taxRules={taxes.data?.items ?? []}
        defaultValues={defaultProductFormValues}
        onSubmit={async (values) => {
          const product = await createProduct.mutateAsync(toProductRequest(values));
          navigate(PATHS.masterdata.products.detail(product.id));
        }}
      />
    </div>
  );
}
