import { Store } from "lucide-react";

import { SaleCreatePage } from "@/features/pos/sales/pages/SaleCreatePage";
import { SaleDetailPage } from "@/features/pos/sales/pages/SaleDetailPage";
import { SaleListPage } from "@/features/pos/sales/pages/SaleListPage";
import { PATHS } from "@/paths";
import type { AppRoute } from "@/shared/routes";

/** The pos route tree, one entry per screen (apps/web/AGENTS.md). */
export const posRoutes: AppRoute[] = [
  {
    path: PATHS.pos.cashier,
    title: "Kasir",
    permission: "pos.sale.create",
    element: <SaleCreatePage />,
    menu: { group: "Penjualan", label: "Kasir", groupIcon: Store },
  },
  {
    path: PATHS.pos.sales.list,
    title: "Daftar penjualan",
    permission: "pos.sale.read",
    element: <SaleListPage />,
    menu: { group: "Penjualan", label: "Daftar penjualan", groupIcon: Store },
  },
  {
    path: PATHS.pos.sales.detail(":saleId"),
    title: "Detail penjualan",
    permission: "pos.sale.read",
    element: <SaleDetailPage />,
  },
];
