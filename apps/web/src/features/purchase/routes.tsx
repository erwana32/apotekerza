import { ShoppingCart } from "lucide-react";

import { GoodsReceiptCreatePage } from "@/features/purchase/goodsReceipts/pages/GoodsReceiptCreatePage";
import { GoodsReceiptDetailPage } from "@/features/purchase/goodsReceipts/pages/GoodsReceiptDetailPage";
import { GoodsReceiptListPage } from "@/features/purchase/goodsReceipts/pages/GoodsReceiptListPage";
import { PATHS } from "@/paths";
import type { AppRoute } from "@/shared/routes";

/** The purchase route tree, one entry per screen (apps/web/AGENTS.md). */
export const purchaseRoutes: AppRoute[] = [
  {
    path: PATHS.purchase.goodsReceipts.list,
    title: "Penerimaan barang",
    permission: "purchase.receipt.read",
    element: <GoodsReceiptListPage />,
    menu: { group: "Pembelian", label: "Penerimaan barang", groupIcon: ShoppingCart },
  },
  {
    path: PATHS.purchase.goodsReceipts.create,
    title: "Penerimaan barang baru",
    permission: "purchase.receipt.write",
    element: <GoodsReceiptCreatePage />,
  },
  {
    path: PATHS.purchase.goodsReceipts.detail(":goodsReceiptId"),
    title: "Detail penerimaan barang",
    permission: "purchase.receipt.read",
    element: <GoodsReceiptDetailPage />,
  },
];
