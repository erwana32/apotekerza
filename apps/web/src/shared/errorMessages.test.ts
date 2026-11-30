import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { ERROR_MESSAGE_FALLBACK, ERROR_MESSAGES, messageForCode, messageForError } from "./errorMessages";
import { ApiError } from "./apiClient";

/**
 * The documented identity error codes, read from the module doc so a code added
 * to `docs/modules/identity.md` without a message fails this test.
 */
const identityDoc = readFileSync(
  fileURLToPath(new URL("../../../../docs/modules/identity.md", import.meta.url)),
  "utf8",
);

const documentedIdentityCodes = [
  ...new Set(
    [...identityDoc.matchAll(/^\| `([A-Z][A-Z0-9_]+)` \|/gm)].map((match) => match[1]),
  ),
];

/** Codes the prompt requires in addition to the identity table. */
const EXTRA_CODES = ["INTERNAL_ERROR", "NETWORK_ERROR"];

describe("errorMessages completeness", () => {
  it("finds the documented identity error codes", () => {
    expect(documentedIdentityCodes.length).toBeGreaterThanOrEqual(12);
    expect(documentedIdentityCodes).toContain("INVALID_CREDENTIALS");
    expect(documentedIdentityCodes).toContain("VALIDATION_FAILED");
  });

  it("has an Indonesian message for every documented code", () => {
    for (const code of [...documentedIdentityCodes, ...EXTRA_CODES]) {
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

  it("falls back for a non-API failure", () => {
    expect(messageForError(new Error("boom"))).toBe(ERROR_MESSAGE_FALLBACK);
  });
});
