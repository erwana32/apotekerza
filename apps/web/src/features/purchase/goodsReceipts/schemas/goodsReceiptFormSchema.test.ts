import { describe, expect, it } from "vitest";

import { dueDate, earliestDate, resumedReceiptDate, todayInJakarta } from "./goodsReceiptFormSchema";

describe("dueDate", () => {
  it("adds the term to the invoice date", () => {
    expect(dueDate("2027-01-31", "30")).toBe("2027-03-02");
    expect(dueDate("2027-01-31", "")).toBe("");
    expect(dueDate("", "30")).toBe("");
  });
});

describe("dates of a receipt", () => {
  it("reaches back one year", () => {
    expect(earliestDate("2027-01-01")).toBe("2026-01-01");
  });

  it("moves an untouched receipt date of a draft to today and keeps a chosen one", () => {
    const savedAt = "2026-12-01T03:00:00Z";
    expect(resumedReceiptDate("2026-12-01", savedAt)).toBe(todayInJakarta());
    expect(resumedReceiptDate("2026-11-20", savedAt)).toBe("2026-11-20");
  });
});
