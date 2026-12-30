import { describe, expect, it } from "vitest";

import { PATHS } from "@/paths";
import { buildMenu, filterMenu } from "@/shared/menu";

import { masterdataRoutes } from "./routes";

const READ_PERMISSIONS = [
  "ms.product.read",
  "ms.category.read",
  "ms.unit.read",
  "ms.warehouse.read",
  "ms.rack.read",
  "ms.contact.read",
  "ms.tax.read",
  "ms.company.read",
];

/** The route tree is the single source of both the guard and the sidebar. */
describe("masterdata routes", () => {
  it("declares every path and its guard permission", () => {
    const byPath = new Map(masterdataRoutes.map((route) => [route.path, route.permission]));

    expect(byPath.get(PATHS.masterdata.products.list)).toBe("ms.product.read");
    expect(byPath.get(PATHS.masterdata.products.create)).toBe("ms.product.write");
    expect(byPath.get(PATHS.masterdata.products.detail(":productId"))).toBe("ms.product.read");
    expect(byPath.get(PATHS.masterdata.products.edit(":productId"))).toBe("ms.product.write");
    expect(byPath.get(PATHS.masterdata.productCategories.list)).toBe("ms.category.read");
    expect(byPath.get(PATHS.masterdata.units.list)).toBe("ms.unit.read");
    expect(byPath.get(PATHS.masterdata.warehouses.list)).toBe("ms.warehouse.read");
    expect(byPath.get(PATHS.masterdata.racks.list)).toBe("ms.rack.read");
    expect(byPath.get(PATHS.masterdata.contacts.list)).toBe("ms.contact.read");
    expect(byPath.get(PATHS.masterdata.taxRules.list)).toBe("ms.tax.read");
    expect(byPath.get(PATHS.masterdata.taxRules.edit(":taxRuleId"))).toBe("ms.tax.write");
    expect(byPath.get(PATHS.masterdata.companies.list)).toBe("ms.company.read");
    expect(byPath.get(PATHS.masterdata.companies.detail(":companyId"))).toBe(
      "ms.company.read",
    );
    expect(byPath.get(PATHS.masterdata.companies.edit(":companyId"))).toBe(
      "ms.company.write",
    );
  });

  it("puts the masters in Master Data and the company and settings in Pengaturan", () => {
    const menu = buildMenu(masterdataRoutes);
    const group = menu.find((item) => item.label === "Master Data");

    expect(group?.items.map((item) => item.path)).toEqual([
      PATHS.masterdata.products.list,
      PATHS.masterdata.productCategories.list,
      PATHS.masterdata.units.list,
      PATHS.masterdata.warehouses.list,
      PATHS.masterdata.racks.list,
      PATHS.masterdata.contacts.list,
      PATHS.masterdata.taxRules.list,
    ]);
    expect(group?.items.map((item) => item.label)).toEqual([
      "Produk",
      "Kategori produk",
      "Satuan",
      "Gudang",
      "Rak",
      "Kontak",
      "Aturan pajak",
    ]);
    const settings = menu.find((item) => item.label === "Pengaturan");
    expect(settings?.items.map((item) => item.label)).toEqual(["Perusahaan", "Umum"]);
    expect(settings?.items.every((item) => item.permission?.endsWith(".read"))).toBe(true);
    expect(group?.items.every((item) => item.permission?.endsWith(".read"))).toBe(true);
  });

  it("hides the whole group from a user without masterdata permissions", () => {
    const hasPermission = (permission: string) => READ_PERMISSIONS.includes(permission);
    const menu = filterMenu(buildMenu(masterdataRoutes), hasPermission);

    expect(menu.find((item) => item.label === "Master Data")?.items).toHaveLength(7);
    expect(filterMenu(buildMenu(masterdataRoutes), () => false)).toEqual([]);
  });
});
