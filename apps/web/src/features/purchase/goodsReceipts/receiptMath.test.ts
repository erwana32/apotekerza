import { describe, expect, it } from "vitest";

import { baseQuantity, isPositive, sumMoney, unitPrice } from "./receiptMath";

describe("receiptMath", () => {
  it("converts to the smallest unit", () => {
    expect(baseQuantity("2", 100)).toBe("200.0000");
    expect(baseQuantity("2.5", 10)).toBe("25.0000");
    expect(baseQuantity("", 10)).toBe("0.0000");
  });

  it("previews the price of one unit, rounded half up", () => {
    expect(unitPrice("150000.00", "2")).toBe("75000.00");
    expect(unitPrice("10000.00", "3")).toBe("3333.33");
    expect(unitPrice("0.01", "2")).toBe("0.01");
    expect(unitPrice("100.00", "0")).toBe("");
  });

  it("adds money without losing cents", () => {
    expect(sumMoney(["0.10", "0.20", ""])).toBe("0.30");
    expect(sumMoney(["9999999999999999.99", "0.01"])).toBe("10000000000000000.00");
  });

  it("tells a quantity above zero", () => {
    expect(isPositive("0.0001")).toBe(true);
    expect(isPositive("0")).toBe(false);
  });
});
