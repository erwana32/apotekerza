import type { ComponentProps } from "react";

import { useWarehouseList } from "@/features/masterdata/warehouses/hooks/useWarehouses";
import { Select } from "@/shared/ui/Select";

/** The warehouses in use; the empty choice is the default one. */
export function WarehouseSelect(props: ComponentProps<"select">) {
  const query = useWarehouseList({ isActive: true });
  const warehouses = query.data?.pages.flatMap((page) => page.items) ?? [];
  const main = warehouses.find((warehouse) => warehouse.isDefault);
  return (
    <Select {...props}>
      <option value="">{main?.name ?? "Gudang utama"}</option>
      {warehouses
        .filter((warehouse) => !warehouse.isDefault)
        .map((warehouse) => (
          <option key={warehouse.id} value={warehouse.id}>
            {warehouse.name}
          </option>
        ))}
    </Select>
  );
}
