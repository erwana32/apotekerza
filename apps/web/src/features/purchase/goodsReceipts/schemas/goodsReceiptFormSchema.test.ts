import { describe, expect, it } from "vitest";

import { dueDate } from "./goodsReceiptFormSchema";

describe("dueDate", () => {
  it("adds the term to the invoice date", () => {
    expect(dueDate("2027-01-31", "30")).toBe("2027-03-02");
    expect(dueDate("2027-01-31", "")).toBe("");
    expect(dueDate("", "30")).toBe("");
  });
});
