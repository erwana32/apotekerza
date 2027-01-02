import { ChartColumn } from "lucide-react";

import { DashboardPage } from "@/app/pages/DashboardPage";
import { identityRoutes } from "@/features/identity/routes";
import { masterdataRoutes } from "@/features/masterdata/routes";
import { posRoutes } from "@/features/pos/routes";
import { purchaseRoutes } from "@/features/purchase/routes";
import { PATHS } from "@/paths";
import { buildMenu, filterMenu, type MenuGroup } from "@/shared/menu";
import type { AppRoute } from "@/shared/routes";

/**
 * The complete route tree, composed from one `routes.tsx` per module. The
 * sidebar (`buildMenu`) and the router both read this array, so a screen can
 * never appear in the menu without a route, or the other way round.
 */
export const appRoutes: AppRoute[] = [
  {
    path: PATHS.home,
    title: "Ringkasan",
    element: <DashboardPage />,
    // Dashboard is a group like Identitas and Master Data: it will get more
    // screens later, so the first one is "Ringkasan" inside the group.
    menu: { group: "Dashboard", label: "Ringkasan", groupIcon: ChartColumn },
  },
  // Daily transactions come before the setup groups.
  ...posRoutes,
  ...purchaseRoutes,
  ...identityRoutes,
  ...masterdataRoutes,
];

/**
 * baseMenuGroups builds the sidebar from the route tree and keeps only the
 * entries the user may open. It is a pure function of the permission check, so
 * the shell and its test agree on what is visible.
 */
export function baseMenuGroups(hasPermission: (permission: string) => boolean): MenuGroup[] {
  return filterMenu(buildMenu(appRoutes), hasPermission);
}
