import { describe, expect, it } from "vitest";

import { addOne, changeOf, quickAmounts, shortProducts } from "./posMath";

describe("posMath", () => {
  it("computes the change exactly, or nothing when the money is short", () => {
    expect(changeOf("20000", "14100.00")).toBe("5900.00");
    expect(changeOf("14100", "14100.00")).toBe("0.00");
    expect(changeOf("14099.99", "14100.00")).toBeNull();
  });

  it("offers each round amount above the total once", () => {
    expect(quickAmounts("14100.00")).toEqual(["20000.00", "50000.00", "100000.00"]);
    expect(quickAmounts("50000.00")).toEqual(["60000.00", "100000.00"]);
  });

  it("adds one to a quantity", () => {
    expect(addOne("1.5")).toBe("2.5000");
  });

  it("adds up the lines of one product against its stock", () => {
    const line = { productId: "p", conversionFactor: 10, availableQuantity: "25.0000" };
    expect(shortProducts([{ ...line, quantity: "2" }]).size).toBe(0);
    expect(shortProducts([{ ...line, quantity: "2" }, { ...line, quantity: "1" }])).toEqual(new Set(["p"]));
  });
});
