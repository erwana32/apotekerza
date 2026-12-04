import { describe, expect, it } from "vitest";

import { PRODUCT_TABS, problemsByTab, tabForField } from "./productFormTabs";

describe("tabForField", () => {
  it("puts each field in the tab that shows it", () => {
    expect(tabForField("name")).toBe("units"); // always on screen, counts in the first tab
    expect(tabForField("hetAmount")).toBe("units");
    expect(tabForField("minStock")).toBe("purchase");
    expect(tabForField("barcode")).toBe("details");
    expect(tabForField("somethingNew")).toBe("details");
  });

  it("has the three tabs of the regrouped form, in order", () => {
    expect(PRODUCT_TABS.map((tab) => tab.label)).toEqual(["Satuan & harga", "Pembelian & stok", "Detail"]);
  });
});

describe("problemsByTab", () => {
  it("counts one problem per failed field in its own tab", () => {
    expect(
      problemsByTab({ name: { message: "x" }, referenceCostAmount: { message: "y" }, notes: { message: "z" } }),
    ).toEqual({ units: 2, purchase: 0, details: 1 });
  });

  it("counts each failed unit field in the Satuan & harga tab, plus a message on the list itself", () => {
    const units = [
      undefined,
      { unitId: { message: "a" } },
      { conversionFactor: { message: "b" }, sellingPriceAmount: { message: "c" } },
    ] as unknown[];
    expect(problemsByTab({ units })).toEqual({ units: 3, purchase: 0, details: 0 });

    const withMessage = Object.assign([...units], { message: "Satuan terkecil wajib" });
    expect(problemsByTab({ units: withMessage }).units).toBe(4);
  });

  it("ignores the form-level message", () => {
    expect(problemsByTab({ root: { message: "gagal" } })).toEqual({ units: 0, purchase: 0, details: 0 });
  });
});
