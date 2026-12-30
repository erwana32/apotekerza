import { MasterListPage, type MasterCopy } from "@/shared/list/MasterListPage";
import type { Warehouse } from "@/shared/api/types";

import { useCreateWarehouse, useUpdateWarehouse, useWarehouseList } from "../hooks/useWarehouses";

const copy: MasterCopy = {
  title: "Gudang",
  noun: "gudang",
  hintNoun: "gudang",
  createLabel: "Gudang baru",
  writePermission: "ms.warehouse.write",
  historyEntity: "warehouse",
  nameTakenCode: "WAREHOUSE_NAME_TAKEN",
  csvFile: "gudang.csv",
};

const extraField = {
  label: "Kepala gudang",
  hint: "Nama kepala gudang, boleh dikosongkan.",
};

/**
 * WarehouseListPage is the list of gudang (warehouses). Create and edit are the
 * shared master dialog (docs/modules/masterdata.md): a gudang is a name, an
 * optional kepala gudang, and an active flag. The default gudang is seeded per
 * company and is read-only in this API — there is no "Jadikan gudang utama"
 * action and no default badge.
 */
export function WarehouseListPage() {
  return (
    <MasterListPage<Warehouse>
      copy={copy}
      useList={useWarehouseList}
      useCreate={useCreateWarehouse}
      useUpdate={useUpdateWarehouse}
      extraField={extraField}
    />
  );
}
