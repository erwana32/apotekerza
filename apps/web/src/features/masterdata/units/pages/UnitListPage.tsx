import { MasterListPage, type MasterCopy } from "@/shared/list/MasterListPage";
import type { Unit } from "@/shared/api/types";

import { useCreateUnit, useUnitList, useUpdateUnit } from "../hooks/useUnits";

const copy: MasterCopy = {
  title: "Satuan",
  noun: "satuan",
  hintNoun: "satuan",
  createLabel: "Satuan baru",
  writePermission: "ms.unit.write",
  historyEntity: "unit",
  nameTakenCode: "UNIT_NAME_TAKEN",
  csvFile: "satuan.csv",
};

/**
 * UnitListPage is the list of units. The conversion factor and the selling price
 * live on the product's unit row, not here: a unit is only a name and an active
 * flag, chosen from by every product.
 */
export function UnitListPage() {
  return (
    <MasterListPage<Unit>
      copy={copy}
      useList={useUnitList}
      useCreate={useCreateUnit}
      useUpdate={useUpdateUnit}
    />
  );
}
