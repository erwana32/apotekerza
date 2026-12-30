import { MasterListPage, type MasterCopy } from "@/shared/list/MasterListPage";
import type { Rack } from "@/shared/api/types";

import { useCreateRack, useUpdateRack, useRackList } from "../hooks/useRacks";

const copy: MasterCopy = {
  title: "Rak",
  noun: "rak",
  hintNoun: "rak",
  createLabel: "Rak baru",
  writePermission: "ms.rack.write",
  historyEntity: "rack",
  nameTakenCode: "RACK_NAME_TAKEN",
  csvFile: "rak.csv",
};

/**
 * RackListPage is the list of rak (racks). Create and edit are the shared
 * master dialog (docs/modules/masterdata.md): a rack is a name and an active
 * flag only — a rack has no relation to a gudang.
 */
export function RackListPage() {
  return (
    <MasterListPage<Rack>
      copy={copy}
      useList={useRackList}
      useCreate={useCreateRack}
      useUpdate={useUpdateRack}
    />
  );
}
