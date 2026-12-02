import { describe, expect, it } from "vitest";

import { problemsByTab, tabForField } from "./productFormTabs";

describe("tabForField", () => {
  it("puts each field in the tab that shows it", () => {
    expect(tabForField("name")).toBe("general");
    expect(tabForField("hetAmount")).toBe("price");
    expect(tabForField("minStock")).toBe("price");
    expect(tabForField("drugClass")).toBe("more");
    expect(tabForField("somethingNew")).toBe("more");
  });
});

describe("problemsByTab", () => {
  it("counts one problem per failed field in its own tab", () => {
    expect(
      problemsByTab({ name: { message: "x" }, referenceCostAmount: { message: "y" }, notes: { message: "z" } }),
    ).toEqual({ general: 1, price: 1, more: 1 });
  });

  it("counts each failed unit field in the tab that shows it, plus a message on the list itself", () => {
    const units = [
      undefined,
      { unitName: { message: "a" } },
      { conversionFactor: { message: "b" }, sellingPriceAmount: { message: "c" } },
    ] as unknown[];
    expect(problemsByTab({ units })).toEqual({ general: 2, price: 1, more: 0 });

    const withMessage = Object.assign([...units], { message: "Satuan terkecil wajib" });
    expect(problemsByTab({ units: withMessage }).general).toBe(3);
  });

  it("ignores the form-level message", () => {
    expect(problemsByTab({ root: { message: "gagal" } })).toEqual({ general: 0, price: 0, more: 0 });
  });
});
