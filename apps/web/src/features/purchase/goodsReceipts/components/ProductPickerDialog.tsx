import { useState } from "react";

import { useProductList } from "@/features/masterdata/products/hooks/useProducts";
import type { Product } from "@/shared/api/types";
import { ListError } from "@/shared/list/ListError";
import { Button } from "@/shared/ui/Button";
import { Dialog } from "@/shared/ui/Dialog";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";
import { Spinner } from "@/shared/ui/Spinner";
import { useDebouncedValue } from "@/shared/useDebouncedValue";

const SHOWN = 20;

/**
 * ProductPickerDialog searches the product master and hands back the chosen
 * product. Render it beside the form, never inside it, so Enter in its search
 * box cannot save the receipt.
 */
export function ProductPickerDialog({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (product: Product) => void;
}) {
  return (
    <Dialog open={open} title="Pilih produk" onClose={onClose} className="max-w-lg">
      {open && <ProductSearch onPick={onPick} />}
      <div className="mt-4 flex justify-end">
        <Button variant="secondary" onClick={onClose}>
          Tutup
        </Button>
      </div>
    </Dialog>
  );
}

function ProductSearch({ onPick }: { onPick: (product: Product) => void }) {
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search);
  const query = useProductList({ search: debounced, sort: "name" });
  const products = query.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div>
      <Label htmlFor="goods-receipt-product-search">Cari produk</Label>
      <Input
        id="goods-receipt-product-search"
        className="mt-1"
        value={search}
        placeholder="Nama, SKU, atau barcode"
        autoComplete="off"
        onChange={(event) => setSearch(event.target.value)}
      />
      <div className="mt-3 max-h-72 overflow-y-auto">
        {query.isLoading ? (
          <Spinner label="Mencari produk…" />
        ) : query.isError ? (
          <ListError error={query.error} onRetry={() => void query.refetch()} />
        ) : products.length === 0 ? (
          <p className="text-sm text-ink-muted">Tidak ada produk yang cocok.</p>
        ) : (
          <ul className="divide-y divide-line">
            {products.slice(0, SHOWN).map((product) => (
              <li key={product.id}>
                <button
                  type="button"
                  className="w-full px-2 py-2 text-left hover:bg-brand-pink-tint"
                  onClick={() => onPick(product)}
                >
                  <span className="block text-sm text-ink">{product.name}</span>
                  <span className="block text-xs text-ink-muted">{product.code}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {products.length > SHOWN && (
        <p className="mt-2 text-xs text-ink-muted">Ketik nama atau SKU untuk mempersempit hasil.</p>
      )}
    </div>
  );
}
