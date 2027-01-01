import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { PATHS } from "@/paths";
import { useAuth } from "@/shared/auth/AuthProvider";
import { PageHeader } from "@/shared/components/PageHeader";
import { flash } from "@/shared/list/flashState";

import { GoodsReceiptForm } from "../components/GoodsReceiptForm";
import { useReceiveGoods } from "../hooks/useGoodsReceipts";
import { toReceiveGoodsRequest } from "../schemas/goodsReceiptFormSchema";

/** GoodsReceiptCreatePage posts a new goods receipt and opens it. */
export function GoodsReceiptCreatePage() {
  const navigate = useNavigate();
  const receiveGoods = useReceiveGoods();
  const { user, hasPermission } = useAuth();
  // One id for the life of the form, so a retry cannot receive the goods twice.
  const [clientRequestId, setClientRequestId] = useState<string>(() => crypto.randomUUID());

  return (
    <div>
      <PageHeader
        back={{ to: PATHS.purchase.goodsReceipts.list, label: "Penerimaan barang" }}
        title="Penerimaan barang baru"
      />
      <GoodsReceiptForm
        cancelTo={PATHS.purchase.goodsReceipts.list}
        draftKey={user ? `apotekerza.draft.goodsReceipt.${user.companyId}.${user.id}` : undefined}
        canAddSupplier={hasPermission("ms.contact.write")}
        canPickWarehouse={hasPermission("ms.warehouse.read")}
        requestId={clientRequestId}
        onResumeRequestId={setClientRequestId}
        onSubmit={async (values) => {
          const { receipt, replayed } = await receiveGoods.mutateAsync(
            toReceiveGoodsRequest(values, clientRequestId),
          );
          navigate(
            PATHS.purchase.goodsReceipts.detail(receipt.id),
            flash(
              replayed
                ? `Penerimaan ini sudah tersimpan sebelumnya sebagai ${receipt.documentNumber}. Periksa isinya.`
                : `Penerimaan barang ${receipt.documentNumber} disimpan.`,
            ),
          );
        }}
      />
    </div>
  );
}
