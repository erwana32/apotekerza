import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  PERMISSION_WARNINGS,
  warningForPermission,
} from "./permissionWarnings";

/**
 * The permission registry, read from the spec, so a warning key that is not a
 * real `x-permission` fails here instead of silently never rendering.
 */
const openapi = readFileSync(
  fileURLToPath(new URL("../../../../../../api/openapi.yaml", import.meta.url)),
  "utf8",
);

const declaredPermissions = new Set(
  [...openapi.matchAll(/^\s*x-permission:\s*(\S+)/gm)].map((match) => match[1]),
);

describe("permissionWarnings", () => {
  it("finds the declared permissions in the spec", () => {
    expect(declaredPermissions.size).toBeGreaterThan(0);
    expect(declaredPermissions).toContain("identity.user.write");
    expect(declaredPermissions).toContain("identity.group.write");
  });

  it("only warns about permissions that exist in api/openapi.yaml", () => {
    for (const code of Object.keys(PERMISSION_WARNINGS)) {
      expect(declaredPermissions.has(code), code).toBe(true);
    }
  });

  it("returns the warning for a high-privilege permission", () => {
    expect(warningForPermission("identity.user.write")).toBe(
      PERMISSION_WARNINGS["identity.user.write"],
    );
    expect(warningForPermission("identity.group.write")).toBe(
      PERMISSION_WARNINGS["identity.group.write"],
    );
  });

  it("returns nothing for an ordinary permission", () => {
    expect(warningForPermission("identity.user.read")).toBeUndefined();
  });
});
