import type { ComponentType } from "react";

import type { AppRoute } from "./routes";

export type MenuItem = {
  label: string;
  path: string;
  /** `x-permission` the entry needs; the menu hides the entry without it. */
  permission?: string;
};

export type MenuGroup = {
  label: string;
  /** The icon of the main menu entry; the items inside it have none. */
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;
  items: MenuItem[];
};

/**
 * buildMenu derives the sidebar from the route tree. Only routes that declare
 * `menu` appear, so `new`/detail/edit routes never leak into the navigation.
 * Groups keep the order in which their first route appears.
 */
export function buildMenu(routes: AppRoute[]): MenuGroup[] {
  const groups: MenuGroup[] = [];
  const byLabel = new Map<string, MenuGroup>();

  for (const route of routes) {
    if (!route.menu) {
      continue;
    }
    let group = byLabel.get(route.menu.group);
    if (!group) {
      group = { label: route.menu.group, icon: route.menu.groupIcon, items: [] };
      byLabel.set(route.menu.group, group);
      groups.push(group);
    }
    group.items.push({
      label: route.menu.label,
      path: route.path,
      permission: route.permission,
    });
  }

  return groups;
}

/**
 * filterMenu keeps only the entries the user may open and drops a group that
 * becomes empty. An entry without a permission is shown to every signed-in user.
 */
export function filterMenu(
  menu: MenuGroup[],
  hasPermission: (permission: string) => boolean,
): MenuGroup[] {
  return menu
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.permission || hasPermission(item.permission)),
    }))
    .filter((group) => group.items.length > 0);
}
