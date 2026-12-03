import { describe, expect, it } from "vitest";

import { buildMenu, filterMenu } from "./menu";
import type { AppRoute } from "./routes";

const Icon = () => null;

const routes: AppRoute[] = [
  {
    path: "/",
    title: "Dashboard",
    element: null,
    menu: { group: "Dashboard", label: "Ringkasan", groupIcon: Icon },
  },
  {
    path: "/identity/users",
    title: "Pengguna",
    permission: "identity.user.read",
    element: null,
    menu: { group: "Identitas", label: "Pengguna", groupIcon: Icon },
  },
  {
    path: "/identity/access-groups",
    title: "Grup akses",
    permission: "identity.group.read",
    element: null,
    menu: { group: "Identitas", label: "Grup akses", groupIcon: Icon },
  },
  {
    // A detail route must never appear in the menu.
    path: "/identity/users/:userId",
    title: "Detail Pengguna",
    permission: "identity.user.read",
    element: null,
  },
];

describe("buildMenu", () => {
  it("groups entries in route order and skips routes without a menu", () => {
    const menu = buildMenu(routes);
    expect(menu.map((group) => group.label)).toEqual(["Dashboard", "Identitas"]);
    expect(menu[1].items.map((item) => item.path)).toEqual([
      "/identity/users",
      "/identity/access-groups",
    ]);
  });
});

describe("filterMenu", () => {
  it("hides entries without permission and keeps entries that need none", () => {
    const menu = filterMenu(buildMenu(routes), (permission) => permission === "identity.group.read");
    expect(menu.map((group) => group.label)).toEqual(["Dashboard", "Identitas"]);
    expect(menu[1].items.map((item) => item.label)).toEqual(["Grup akses"]);
  });

  it("drops a group that becomes empty", () => {
    const menu = filterMenu(buildMenu(routes), () => false);
    expect(menu.map((group) => group.label)).toEqual(["Dashboard"]);
    expect(menu[0].items.map((item) => item.label)).toEqual(["Ringkasan"]);
  });
});
