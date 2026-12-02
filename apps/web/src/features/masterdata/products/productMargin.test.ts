import { describe, expect, it } from "vitest";

import { marginForUnit } from "./productMargin";

describe("marginForUnit", () => {
  it("computes amount and percent from the reference cost and conversion factor", () => {
    expect(marginForUnit("500.00", "300.00", 1)).toEqual({ amount: "200.00", percentTenths: 400n });
    expect(marginForUnit("5000.00", "300.00", 10)).toEqual({
      amount: "2000.00",
      percentTenths: 400n,
    });
  });

  it("keeps a loss negative", () => {
    expect(marginForUnit("100.00", "150.00", 1)).toEqual({
      amount: "-50.00",
      percentTenths: -500n,
    });
  });

  it("has no margin when the selling price is zero", () => {
    expect(marginForUnit("0.00", "300.00", 1)).toEqual({ amount: null, percentTenths: null });
  });

  it("rounds only at display precision (one decimal of a percent)", () => {
    expect(marginForUnit("3.00", "1.00", 1).percentTenths).toBe(667n);
  });
});
