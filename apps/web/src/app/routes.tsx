import { LayoutDashboard } from "lucide-react";

import { DashboardPage } from "@/app/pages/DashboardPage";
import { identityRoutes } from "@/features/identity/routes";
import { masterdataRoutes } from "@/features/masterdata/routes";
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
    title: "Dashboard",
    element: <DashboardPage />,
    menu: { group: "Beranda", label: "Dashboard", icon: LayoutDashboard },
  },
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
