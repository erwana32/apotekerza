import { Store } from "lucide-react";

import { SaleCreatePage } from "@/features/pos/sales/pages/SaleCreatePage";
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
];
