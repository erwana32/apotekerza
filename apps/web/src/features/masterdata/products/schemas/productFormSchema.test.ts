import { describe, expect, it } from "vitest";

import { messageForCode } from "@/shared/errorMessages";

import {
  MAX_CATEGORIES,
  defaultProductFormValues,
  productFormSchema,
  toProductRequest,
  type ProductFormValues,
} from "./productFormSchema";

const valid: ProductFormValues = {
  ...defaultProductFormValues,
  code: "OB-PAR500MG",
  name: "Paracetamol 500 mg",
  drugClass: "otc",
  units: [
    { unitId: "m-tablet", conversionFactor: 1, sellingPriceAmount: "500.00" },
    { unitId: "m-strip", conversionFactor: 10, sellingPriceAmount: "5000.00" },
  ],
};

/** The messages of every issue, keyed by its path ("units.1.unitId"). */
function issues(values: ProductFormValues): Record<string, string> {
  const result = productFormSchema.safeParse(values);
  if (result.success) {
    return {};
  }
  return Object.fromEntries(result.error.issues.map((issue) => [issue.path.join("."), issue.message]));
}

describe("productFormSchema categories", () => {
  it("accepts none, one, and exactly the limit", () => {
    expect(MAX_CATEGORIES).toBe(3);
    expect(issues({ ...valid, categoryIds: [] })).toEqual({});
    expect(issues({ ...valid, categoryIds: ["a"] })).toEqual({});
    expect(issues({ ...valid, categoryIds: ["a", "b", "c"] })).toEqual({});
  });

  it("refuses a fourth category, in words", () => {
    expect(issues({ ...valid, categoryIds: ["a", "b", "c", "d"] })).toEqual({
      categoryIds: "Satu produk paling banyak punya 3 kategori.",
    });
  });

  it("refuses the same category twice", () => {
    expect(issues({ ...valid, categoryIds: ["a", "a"] })).toEqual({
      categoryIds: "Kategori yang sama tidak boleh dipilih dua kali.",
    });
  });
});

describe("productFormSchema units", () => {
  it("asks for a unit on every row", () => {
    const values = {
      ...valid,
      units: [{ unitId: "", conversionFactor: 1, sellingPriceAmount: "500.00" }],
    };
    expect(issues(values)).toEqual({ "units.0.unitId": "Satuan wajib dipilih." });
  });

  it("refuses a unit used by two rows, on the second row", () => {
    const values = {
      ...valid,
      units: [
        { unitId: "m-tablet", conversionFactor: 1, sellingPriceAmount: "500.00" },
        { unitId: "m-tablet", conversionFactor: 10, sellingPriceAmount: "5000.00" },
      ],
    };
    expect(issues(values)).toEqual({ "units.1.unitId": messageForCode("UNIT_NAME_DUPLICATE") });
  });

  it("keeps every rule of Prompt 1.4: one smallest unit, unique factors", () => {
    expect(
      issues({ ...valid, units: [{ unitId: "m-strip", conversionFactor: 10, sellingPriceAmount: "5000.00" }] }),
    ).toEqual({ "units.0.conversionFactor": "Harus ada satu satuan dengan faktor 1." });
    expect(
      issues({
        ...valid,
        units: [
          { unitId: "m-tablet", conversionFactor: 1, sellingPriceAmount: "500.00" },
          { unitId: "m-strip", conversionFactor: 5, sellingPriceAmount: "2500.00" },
          { unitId: "m-box", conversionFactor: 5, sellingPriceAmount: "2500.00" },
        ],
      }),
    ).toEqual({ "units.2.conversionFactor": "Faktor konversi sudah dipakai satuan lain." });
  });

  it("keeps the HET rule: a price above HET times its factor fails on its row", () => {
    // HET 600 allows a strip of 10 to sell at 6.000,00 at most.
    const values = {
      ...valid,
      hetAmount: "600.00",
      units: [
        { unitId: "m-tablet", conversionFactor: 1, sellingPriceAmount: "500.00" },
        { unitId: "m-strip", conversionFactor: 10, sellingPriceAmount: "6000.01" },
      ],
    };
    expect(issues(values)).toEqual({ "units.1.sellingPriceAmount": messageForCode("PRICE_EXCEEDS_HET") });
    expect(
      issues({ ...values, units: [values.units[0], { ...values.units[1], sellingPriceAmount: "6000.00" }] }),
    ).toEqual({});
  });
});

describe("toProductRequest", () => {
  it("sends the category ids and the unit ids, never a name", () => {
    const request = toProductRequest({
      ...valid,
      categoryIds: ["c-flu", "c-bebas"],
      units: [
        { id: "row-1", unitId: "m-tablet", conversionFactor: 1, sellingPriceAmount: "500.00" },
        { unitId: "m-strip", conversionFactor: 10, sellingPriceAmount: "5000.00" },
      ],
    });

    expect(request.categoryIds).toEqual(["c-flu", "c-bebas"]);
    expect(request.units).toEqual([
      { id: "row-1", unitId: "m-tablet", conversionFactor: 1, sellingPriceAmount: "500.00" },
      { unitId: "m-strip", conversionFactor: 10, sellingPriceAmount: "5000.00" },
    ]);
    expect(request).not.toHaveProperty("category");
    expect(request.units[0]).not.toHaveProperty("unitName");
  });

  it("sends an empty list when no category is chosen, so an update clears the set", () => {
    expect(toProductRequest({ ...valid, categoryIds: [] }).categoryIds).toEqual([]);
  });
});
