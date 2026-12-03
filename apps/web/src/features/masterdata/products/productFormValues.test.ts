import { describe, expect, it } from "vitest";

import type { Product } from "@/shared/api/types";

import { productToFormValues } from "./productFormValues";

const product: Product = {
  id: "p1",
  code: "OB-PAR500MG",
  name: "Paracetamol 500 mg",
  productType: "drug",
  drugClass: "otc",
  requiresPrescription: false,
  tracksBatch: true,
  referenceCostAmount: "300.00",
  buyPeriodDays: 0,
  isSold: true,
  categories: [
    { id: "c-flu", name: "Flu & Batuk" },
    { id: "c-bebas", name: "Obat Bebas" },
  ],
  units: [
    { id: "row-1", unitId: "m-tablet", unitName: "Tablet", conversionFactor: 1, sellingPriceAmount: "500.00" },
    { id: "row-2", unitId: "m-strip", unitName: "Strip", conversionFactor: 10, sellingPriceAmount: "5000.00" },
  ],
  createdAt: "2026-12-01T09:00:00Z",
  updatedAt: "2026-12-01T09:00:00Z",
};

describe("productToFormValues", () => {
  it("keeps the ids of the categories, in the order the API returned them", () => {
    expect(productToFormValues(product).categoryIds).toEqual(["c-flu", "c-bebas"]);
  });

  it("keeps each unit row's own id and the id of its unit, and no name", () => {
    const { units } = productToFormValues(product);
    expect(units).toEqual([
      { id: "row-1", unitId: "m-tablet", conversionFactor: 1, sellingPriceAmount: "500.00" },
      { id: "row-2", unitId: "m-strip", conversionFactor: 10, sellingPriceAmount: "5000.00" },
    ]);
  });

  it("gives a product without categories an empty list, never undefined", () => {
    expect(productToFormValues({ ...product, categories: [] }).categoryIds).toEqual([]);
  });
});
