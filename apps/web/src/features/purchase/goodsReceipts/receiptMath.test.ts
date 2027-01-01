import { describe, expect, it } from "vitest";

import { baseQuantity, isAbove100, isPositive, unitCost } from "./receiptMath";

describe("receiptMath", () => {
  it("converts to the smallest unit", () => {
    expect(baseQuantity("2", 100)).toBe("200.0000");
    expect(baseQuantity("2.5", 10)).toBe("25.0000");
    expect(baseQuantity("", 10)).toBe("0.0000");
  });

  it("tells a percentage above 100", () => {
    expect(isAbove100("100.00")).toBe(false);
    expect(isAbove100("100.01")).toBe(true);
    expect(isAbove100("")).toBe(false);
  });

  it("tells a quantity above zero", () => {
    expect(isPositive("0.0001")).toBe(true);
    expect(isPositive("0")).toBe(false);
  });
});

describe("unitCost", () => {
  it("is the total per smallest unit, rounded half up", () => {
    expect(unitCost("1054500.00", "200.0000")).toBe("5272.50");
    expect(unitCost("10000.00", "3.0000")).toBe("3333.33");
    expect(unitCost("100.00", "0.0000")).toBe("");
  });
});
