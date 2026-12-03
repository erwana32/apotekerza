import { describe, expect, it } from "vitest";

import type { Product } from "@/shared/api/types";

import { mastersFromProduct, mergeOptions } from "./productMasters";

describe("mergeOptions", () => {
  const loaded = [
    { id: "a", name: "Antibiotik", isActive: true },
    { id: "b", name: "Vitamin", isActive: false },
  ];

  it("appends the entries saved by a quick-add after the loaded ones", () => {
    expect(mergeOptions(loaded, [{ id: "c", name: "Baru", isActive: true }]).map((option) => option.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("keeps an entry once, from the loaded list, once the refreshed list contains it", () => {
    const merged = mergeOptions(loaded, [{ id: "a", name: "Antibiotik (lama)", isActive: true }]);
    expect(merged).toHaveLength(2);
    expect(merged[0].name).toBe("Antibiotik");
  });

  it("returns the loaded list unchanged when nothing was added", () => {
    expect(mergeOptions(loaded, [])).toEqual(loaded);
  });
});

describe("mastersFromProduct", () => {
  it("builds the options of the read-only detail from what the product carries, without loading a master", () => {
    const product = {
      categories: [{ id: "c1", name: "Obat Bebas" }],
      units: [
        { id: "row-1", unitId: "m-tablet", unitName: "Tablet", conversionFactor: 1, sellingPriceAmount: "500.00" },
      ],
    } as Product;

    expect(mastersFromProduct(product)).toEqual({
      categories: [{ id: "c1", name: "Obat Bebas", isActive: true }],
      units: [{ id: "m-tablet", name: "Tablet", isActive: true }],
    });
  });
});
