import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { ERROR_MESSAGE_FALLBACK, ERROR_MESSAGES, messageForCode, messageForError } from "./errorMessages";
import { ApiError } from "./apiClient";

/**
 * Error codes are read from the module docs, so a code added to
 * `docs/modules/identity.md`, `masterdata.md`, `finance.md`, or `inventory.md` without an
 * Indonesian message fails this test (apps/web/AGENTS.md, "Errors").
 */
function documentedCodes(docPath: string): string[] {
  const doc = readFileSync(fileURLToPath(new URL(docPath, import.meta.url)), "utf8");
  return [
    ...new Set([...doc.matchAll(/^\| `([A-Z][A-Z0-9_]+)` \|/gm)].map((match) => match[1])),
  ];
}

const documentedIdentityCodes = documentedCodes("../../../../docs/modules/identity.md");
const documentedMasterdataCodes = documentedCodes("../../../../docs/modules/masterdata.md");
const documentedFinanceCodes = documentedCodes("../../../../docs/modules/finance.md");
const documentedInventoryCodes = documentedCodes("../../../../docs/modules/inventory.md");
const documentedCodesAll = [
  ...new Set([
    ...documentedIdentityCodes,
    ...documentedMasterdataCodes,
    ...documentedFinanceCodes,
    ...documentedInventoryCodes,
  ]),
];

/** Codes the prompt requires in addition to the identity table. */
const EXTRA_CODES = ["INTERNAL_ERROR", "NETWORK_ERROR"];

describe("errorMessages completeness", () => {
  it("finds the documented error codes of every module", () => {
    expect(documentedFinanceCodes).toContain("JOURNAL_UNBALANCED");
    expect(documentedInventoryCodes).toContain("INSUFFICIENT_STOCK");
    expect(documentedIdentityCodes.length).toBeGreaterThanOrEqual(12);
    expect(documentedIdentityCodes).toContain("INVALID_CREDENTIALS");
    expect(documentedMasterdataCodes.length).toBeGreaterThanOrEqual(15);
    expect(documentedMasterdataCodes).toContain("PRODUCT_CODE_TAKEN");
    expect(documentedMasterdataCodes).toContain("SMALLEST_UNIT_LOCKED");
  });

  it("has an Indonesian message for every documented code", () => {
    for (const code of [...documentedCodesAll, ...EXTRA_CODES]) {
      expect(messageForCode(code), code).not.toBe(ERROR_MESSAGE_FALLBACK);
    }
  });

  it("falls back to a generic Indonesian sentence for an unknown code", () => {
    expect(messageForCode("SOMETHING_UNKNOWN")).toBe(ERROR_MESSAGE_FALLBACK);
  });

  it("maps an ApiError by its code, never by the English developer message", () => {
    const error = new ApiError("USER_INACTIVE", 403);
    expect(messageForError(error)).toBe(ERROR_MESSAGES.USER_INACTIVE);
    expect(messageForError(error)).not.toContain("inactive");
  });

  it("shows the agreed Indonesian text for a masterdata code, never the English body", () => {
    const error = new ApiError("PRODUCT_CODE_TAKEN", 409, { reason: "product code already exists" });
    expect(messageForError(error)).toBe("SKU sudah dipakai produk lain. Pakai SKU yang berbeda atau pilih Buatkan SKU.");
    expect(messageForError(error)).not.toContain("taken");
  });

  it("falls back for a non-API failure", () => {
    expect(messageForError(new Error("boom"))).toBe(ERROR_MESSAGE_FALLBACK);
  });
});
