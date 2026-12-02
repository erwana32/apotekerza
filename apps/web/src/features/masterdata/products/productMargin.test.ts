import { describe, expect, it } from "vitest";

import {
  formatScaledPercent,
  markupScaled,
  marginScaled,
  parsePercent,
  priceFromMargin,
  priceFromMarkup,
} from "./productMargin";

describe("two-way margin and markup", () => {
  // cost 1000.00, price 1333.33: margin 25.00 %, markup 33.33 % (the reference system's own example)
  it("derives margin and markup from price and cost", () => {
    expect(marginScaled(133333n, 100000n)).toBe(2500n);
    expect(markupScaled(133333n, 100000n)).toBe(3333n);
    expect(marginScaled(0n, 100000n)).toBeNull();
    expect(markupScaled(100000n, 0n)).toBeNull();
    expect(markupScaled(0n, 100000n)).toBe(-10000n);
  });

  it("derives the price from a margin or a markup", () => {
    expect(priceFromMargin(100000n, 2500n)).toBe(133333n);
    expect(priceFromMarkup(100000n, 2500n)).toBe(125000n);
    expect(priceFromMarkup(100000n, 3333n)).toBe(133330n);
  });

  it("has no price for a margin of 100 % or more, a markup below -100 %, or no cost", () => {
    expect(priceFromMargin(100000n, 10000n)).toBeNull();
    expect(priceFromMarkup(100000n, -10000n)).toBeNull();
    expect(priceFromMargin(0n, 2500n)).toBeNull();
    expect(priceFromMarkup(0n, 2500n)).toBeNull();
  });

  it("keeps a loss negative and survives a huge amount", () => {
    expect(marginScaled(100000n, 150000n)).toBe(-5000n);
    expect(priceFromMargin(900719925474099300n, 5000n)).toBe(1801439850948198600n);
  });

  it("reads and shows percents with a comma and no float", () => {
    expect(parsePercent("33,33")).toBe(3333n);
    expect(parsePercent("-5,5")).toBe(-550n);
    expect(parsePercent("25")).toBe(2500n);
    expect(parsePercent("12.5")).toBe(1250n);
    expect(parsePercent("")).toBeNull();
    expect(parsePercent("abc")).toBeNull();
    expect(parsePercent("1,234")).toBeNull();
    expect(formatScaledPercent(3333n)).toBe("33,33");
    expect(formatScaledPercent(2500n)).toBe("25");
    expect(formatScaledPercent(-550n)).toBe("-5,5");
    expect(formatScaledPercent(null)).toBe("");
  });
});

