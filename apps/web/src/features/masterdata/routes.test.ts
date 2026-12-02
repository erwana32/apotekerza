import { describe, expect, it } from "vitest";

import { PATHS } from "@/paths";
import { buildMenu, filterMenu } from "@/shared/menu";

import { masterdataRoutes } from "./routes";

const READ_PERMISSIONS = [
  "masterdata.product.read",
  "masterdata.contact.read",
  "masterdata.tax.read",
  "masterdata.company.read",
];

/** The route tree is the single source of both the guard and the sidebar. */
describe("masterdata routes", () => {
  it("declares every path and its guard permission", () => {
    const byPath = new Map(masterdataRoutes.map((route) => [route.path, route.permission]));

    expect(byPath.get(PATHS.masterdata.products.list)).toBe("masterdata.product.read");
    expect(byPath.get(PATHS.masterdata.products.create)).toBe("masterdata.product.write");
    expect(byPath.get(PATHS.masterdata.products.detail(":productId"))).toBe("masterdata.product.read");
    expect(byPath.get(PATHS.masterdata.products.edit(":productId"))).toBe("masterdata.product.write");
    expect(byPath.get(PATHS.masterdata.contacts.list)).toBe("masterdata.contact.read");
    expect(byPath.get(PATHS.masterdata.taxRules.list)).toBe("masterdata.tax.read");
    expect(byPath.get(PATHS.masterdata.taxRules.edit(":taxRuleId"))).toBe("masterdata.tax.write");
    expect(byPath.get(PATHS.masterdata.companies.list)).toBe("masterdata.company.read");
    expect(byPath.get(PATHS.masterdata.companies.detail(":companyId"))).toBe(
      "masterdata.company.read",
    );
    expect(byPath.get(PATHS.masterdata.companies.edit(":companyId"))).toBe(
      "masterdata.company.write",
    );
  });

  it("puts four read-guarded entries in the Master Data menu", () => {
    const menu = buildMenu(masterdataRoutes);
    const group = menu.find((item) => item.label === "Master Data");

    expect(group?.items.map((item) => item.path)).toEqual([
      PATHS.masterdata.products.list,
      PATHS.masterdata.contacts.list,
      PATHS.masterdata.taxRules.list,
      PATHS.masterdata.companies.list,
    ]);
    expect(group?.items.map((item) => item.label)).toEqual([
      "Produk",
      "Kontak",
      "Aturan pajak",
      "Perusahaan / Apotek",
    ]);
    expect(group?.items.every((item) => item.permission?.endsWith(".read"))).toBe(true);
  });

  it("hides the whole group from a user without masterdata permissions", () => {
    const hasPermission = (permission: string) => READ_PERMISSIONS.includes(permission);
    const menu = filterMenu(buildMenu(masterdataRoutes), hasPermission);

    expect(menu.find((item) => item.label === "Master Data")?.items).toHaveLength(4);
    expect(filterMenu(buildMenu(masterdataRoutes), () => false)).toEqual([]);
  });
});
