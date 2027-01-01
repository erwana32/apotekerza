import { Label } from "@/shared/ui/Label";
import { Select } from "@/shared/ui/Select";

import { useSuppliers } from "../hooks/useSuppliers";

export type SupplierChoice = { id: string; name: string };

/**
 * SupplierFilter picks one supplier in the filter dialog. It offers inactive
 * suppliers too, because their old receipts stay. Render it only for a user with
 * `ms.contact.read`.
 */
export function SupplierFilter({
  value,
  onChange,
}: {
  value: SupplierChoice | null;
  onChange: (supplier: SupplierChoice | null) => void;
}) {
  const { suppliers } = useSuppliers();

  return (
    <div>
      <Label htmlFor="goods-receipt-filter-supplier">Pemasok</Label>
      <Select
        id="goods-receipt-filter-supplier"
        className="mt-1"
        value={value?.id ?? ""}
        onChange={(event) => {
          const supplier = suppliers.find((item) => item.id === event.target.value);
          onChange(supplier ? { id: supplier.id, name: supplier.name } : null);
        }}
      >
        <option value="">Semua</option>
        {suppliers.map((supplier) => (
          <option key={supplier.id} value={supplier.id}>
            {supplier.isActive ? supplier.name : `${supplier.name} (nonaktif)`}
          </option>
        ))}
      </Select>
    </div>
  );
}
