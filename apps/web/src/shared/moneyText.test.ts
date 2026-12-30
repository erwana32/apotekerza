import { describe, expect, it } from "vitest";

import { decimalFromApi, decimalFromTyped, INTEGER_SPEC, moneyFinal, moneyFromApi, moneyFromTyped } from "./moneyText";

describe("moneyFromTyped", () => {
  it("groups thousands while typing and keeps the API value plain", () => {
    expect(moneyFromTyped("5")).toEqual({ display: "5", value: "5" });
    expect(moneyFromTyped("5000")).toEqual({ display: "5.000", value: "5000" });
    expect(moneyFromTyped("1250000")).toEqual({ display: "1.250.000", value: "1250000" });
  });

  it("uses the comma as the decimal separator and keeps at most two decimals", () => {
    expect(moneyFromTyped("5000,")).toEqual({ display: "5.000,", value: "5000" });
    expect(moneyFromTyped("5000,5")).toEqual({ display: "5.000,5", value: "5000.5" });
    expect(moneyFromTyped("5000,567")).toEqual({ display: "5.000,56", value: "5000.56" });
    expect(moneyFromTyped(",5")).toEqual({ display: "0,5", value: "0.5" });
  });

  it("ignores dots and letters, and drops leading zeros", () => {
    expect(moneyFromTyped("5.000")).toEqual({ display: "5.000", value: "5000" });
    expect(moneyFromTyped("12ab3")).toEqual({ display: "123", value: "123" });
    expect(moneyFromTyped("007")).toEqual({ display: "7", value: "7" });
    expect(moneyFromTyped("0")).toEqual({ display: "0", value: "0" });
  });

  it("is empty when nothing is typed, and stops at 16 whole digits", () => {
    expect(moneyFromTyped("")).toEqual({ display: "", value: "" });
    expect(moneyFromTyped("12345678901234567").value).toBe("1234567890123456");
  });
});

describe("moneyFromApi and moneyFinal", () => {
  it("shows an API amount in full without touching the precision", () => {
    expect(moneyFromApi("5000.00")).toEqual({ display: "5.000,00", value: "5000.00" });
    expect(moneyFromApi("5000.5")).toEqual({ display: "5.000,50", value: "5000.50" });
    expect(moneyFromApi("9007199254740993.99").display).toBe("9.007.199.254.740.993,99");
    expect(moneyFromApi("abc")).toEqual({ display: "", value: "" });
  });

  it("completes the decimals on leaving the field", () => {
    expect(moneyFinal("5000", false)).toEqual({ display: "5.000,00", value: "5000.00" });
    expect(moneyFinal("", false)).toEqual({ display: "0,00", value: "0.00" });
    expect(moneyFinal("", true)).toEqual({ display: "", value: "" });
  });
});

describe("a whole count", () => {
  it("ignores a comma and shows an API number as it is", () => {
    expect(decimalFromTyped("9,5", INTEGER_SPEC)).toEqual({ display: "95", value: "95" });
    expect(decimalFromApi("90", INTEGER_SPEC)).toEqual({ display: "90", value: "90" });
  });
});
