import { describe, expect, it } from "vitest";

import {
  EMPTY_PLACEHOLDER,
  formatDate,
  formatDateTime,
  formatDecimalString,
  formatMoney,
  formatNumber,
  formatPercent,
  formatScaledDecimal,
  formatTime,
} from "./format";

describe("formatNumber", () => {
  it("groups with Indonesian separators", () => {
    expect(formatNumber(12500)).toBe("12.500");
    expect(formatNumber(0)).toBe("0");
    expect(formatNumber(-1500)).toBe("-1.500");
  });

  it("shows the placeholder for a non-finite number", () => {
    expect(formatNumber(Number.NaN)).toBe(EMPTY_PLACEHOLDER);
    expect(formatNumber(Number.POSITIVE_INFINITY)).toBe(EMPTY_PLACEHOLDER);
  });
});

describe("formatMoney", () => {
  it("renders a money decimal string with two decimals and a prefix", () => {
    expect(formatMoney("12500.00")).toBe("Rp 12.500,00");
    expect(formatMoney("12500.5")).toBe("Rp 12.500,50");
    expect(formatMoney("12500")).toBe("Rp 12.500,00");
    expect(formatMoney("0.05")).toBe("Rp 0,05");
  });

  it("keeps a negative amount negative", () => {
    expect(formatMoney("-12500.00")).toBe("-Rp 12.500,00");
  });

  it("does not lose precision on an amount larger than a double can hold exactly", () => {
    // 9007199254740993 is 2^53 + 1, which a double rounds.
    expect(formatMoney("9007199254740993.00")).toBe("Rp 9.007.199.254.740.993,00");
  });

  it("shows the placeholder for a missing or malformed value", () => {
    expect(formatMoney(null)).toBe(EMPTY_PLACEHOLDER);
    expect(formatMoney(undefined)).toBe(EMPTY_PLACEHOLDER);
    expect(formatMoney("")).toBe(EMPTY_PLACEHOLDER);
    expect(formatMoney("12,5")).toBe(EMPTY_PLACEHOLDER);
    expect(formatMoney("1.234.567")).toBe(EMPTY_PLACEHOLDER);
  });
});

describe("formatScaledDecimal", () => {
  it("formats a BigInt scaled to one decimal with an Indonesian comma", () => {
    expect(formatScaledDecimal(400n, 1)).toBe("40,0");
    expect(formatScaledDecimal(-35n, 1)).toBe("-3,5");
    expect(formatScaledDecimal(12345678n, 2)).toBe("123.456,78");
    expect(formatScaledDecimal(100n, 2)).toBe("1,00");
  });
});

describe("formatDecimalString", () => {
  it("renders a quantity string without trailing zeros", () => {
    expect(formatDecimalString("12.5000")).toBe("12,5");
    expect(formatDecimalString("1500.0000")).toBe("1.500");
    expect(formatDecimalString("0.0001")).toBe("0,0001");
    expect(formatDecimalString("7")).toBe("7");
  });

  it("shows the placeholder for a malformed value", () => {
    expect(formatDecimalString("abc")).toBe(EMPTY_PLACEHOLDER);
    expect(formatDecimalString(undefined)).toBe(EMPTY_PLACEHOLDER);
  });
});

describe("date formatting", () => {
  // 17:04 UTC is 00:04 the next day in Asia/Jakarta (UTC+7).
  const iso = "2026-11-30T17:04:00Z";

  it("renders in Asia/Jakarta, not the machine time zone", () => {
    expect(formatDate(iso)).toBe("1 Des 2026");
    expect(formatTime(iso)).toBe("00.04");
    expect(formatDateTime(iso)).toBe("1 Des 2026, 00.04");
  });

  it("shows the placeholder for a missing or invalid timestamp", () => {
    expect(formatDate(null)).toBe(EMPTY_PLACEHOLDER);
    expect(formatDateTime("")).toBe(EMPTY_PLACEHOLDER);
    expect(formatDateTime("not-a-date")).toBe(EMPTY_PLACEHOLDER);
  });
});

describe("formatPercent", () => {
  it("renders a ratio as a percentage", () => {
    expect(formatPercent(0.125)).toBe("12,5%");
    expect(formatPercent(1)).toBe("100%");
  });

  it("shows the placeholder for a non-finite ratio", () => {
    expect(formatPercent(Number.NaN)).toBe(EMPTY_PLACEHOLDER);
  });
});
