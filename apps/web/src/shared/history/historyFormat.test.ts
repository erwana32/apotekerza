import { describe, expect, it } from "vitest";

import {
  actionLabel,
  fieldLabel,
  formatChangeValue,
  formatFieldChange,
  shortId,
} from "./historyFormat";

describe("historyFormat", () => {
  it("labels the identity actions in Indonesian", () => {
    expect(actionLabel("create")).toBe("Dibuat");
    expect(actionLabel("update")).toBe("Diubah");
    expect(actionLabel("deactivate")).toBe("Dinonaktifkan");
    expect(actionLabel("login")).toBe("Masuk");
    expect(actionLabel("logout")).toBe("Keluar");
  });

  it("keeps an unknown action readable instead of inventing a label", () => {
    expect(actionLabel("confirm")).toBe("confirm");
  });

  it("labels known fields and falls back to the field key", () => {
    expect(fieldLabel("displayName")).toBe("Nama tampilan");
    expect(fieldLabel("groupIds")).toBe("Grup");
    expect(fieldLabel("customField")).toBe("customField");
  });

  it("renders a from -> to line for permission lists", () => {
    expect(
      formatFieldChange("permissions", {
        from: ["identity.user.read"],
        to: ["identity.group.read", "identity.user.read"],
      }),
    ).toBe("identity.user.read → identity.group.read, identity.user.read");
  });

  it("renders an empty list as 'tidak ada' and a missing side as the placeholder", () => {
    expect(formatFieldChange("permissions", { from: [], to: ["identity.user.read"] })).toBe(
      "tidak ada → identity.user.read",
    );
    expect(formatFieldChange("displayName", { from: null, to: "Budi" })).toBe("— → Budi");
  });

  it("renders the active flag in Indonesian", () => {
    expect(formatFieldChange("isActive", { from: true, to: false })).toBe("Aktif → Nonaktif");
  });

  it("resolves group ids to names only when the names are known", () => {
    const groupNames = { "group-1": "Kasir" };
    expect(formatChangeValue("groupIds", "group-1", groupNames)).toBe("Kasir");
    expect(formatChangeValue("groupIds", "group-2", groupNames)).toBe("group-2");
    expect(formatChangeValue("groupIds", "group-2")).toBe("group-2");
  });

  it("says a password was updated without showing a value", () => {
    expect(formatFieldChange("password", { changed: true })).toBe("Diperbarui");
  });

  it("never shows raw JSON for an unknown object", () => {
    expect(formatChangeValue("something", { nested: "value" })).toBe("—");
  });

  it("shortens an id for the actor fallback", () => {
    expect(shortId("01a230ac-bd52-7762-b608-fd0ad9503fc8")).toBe("01a230ac");
  });
});
