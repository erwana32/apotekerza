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

  it("reads a cancellation in Indonesian", () => {
    expect(actionLabel("cancel")).toBe("Dibatalkan");
    expect(fieldLabel("status")).toBe("Status dokumen");
    expect(fieldLabel("cancelReason")).toBe("Alasan pembatalan");
    expect(formatFieldChange("status", { from: "posted", to: "cancelled" })).toBe("Diposting → Dibatalkan");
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
        from: ["id.user.read"],
        to: ["id.group.read", "id.user.read"],
      }),
    ).toBe("id.user.read → id.group.read, id.user.read");
  });

  it("renders an empty list as 'tidak ada' and a missing side as the placeholder", () => {
    expect(formatFieldChange("permissions", { from: [], to: ["id.user.read"] })).toBe(
      "tidak ada → id.user.read",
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

describe("historyFormat of a product", () => {
  it("labels the product fields in Indonesian, not by their API names", () => {
    expect(fieldLabel("hetAmount")).toBe("HET");
    expect(fieldLabel("minStock")).toBe("Stok minimum");
    expect(fieldLabel("unitsAdded")).toBe("Satuan ditambah");
    expect(fieldLabel("unitPriceAmount.Box")).toBe("Harga jual Box");
    expect(fieldLabel("conversionFactor.Strip")).toBe("Faktor Strip");
  });

  it("shows quantities and money the Indonesian way, never as 5.0000 or 8000.00", () => {
    expect(formatFieldChange("minStock", { from: "5.0000", to: "1.0000" })).toBe("5 → 1");
    expect(formatFieldChange("maxStock", { from: "1250.5000", to: "20.0000" })).toBe("1.250,5 → 20");
    expect(formatFieldChange("hetAmount", { from: "8000.00", to: null })).toBe("Rp 8.000,00 → —");
    expect(formatFieldChange("unitPriceAmount.Box", { from: "5000.00", to: "5500.00" })).toBe(
      "Rp 5.000,00 → Rp 5.500,00",
    );
    expect(formatFieldChange("ratePercent", { from: "11.00", to: "12.50" })).toBe("11% → 12,5%");
  });

  it("names yes and no, the type, and the drug class", () => {
    expect(formatFieldChange("tracksBatch", { from: false, to: true })).toBe("Tidak → Ya");
    expect(formatFieldChange("isSold", { from: true, to: false })).toBe("Dijual → Tidak dijual");
    expect(formatFieldChange("productType", { from: "drug", to: "medical_device" })).toBe(
      "Obat → Alat kesehatan",
    );
    expect(formatFieldChange("drugClass", { from: null, to: "otc" })).toBe("— → Obat bebas");
    expect(formatFieldChange("buyPeriodDays", { from: 0, to: 14 })).toBe("bawaan (30 hari) → 14 hari");
  });

  it("lists the units of a new product with their factor and price", () => {
    expect(
      formatFieldChange("units", {
        from: [],
        to: [
          { unitName: "Strip", conversionFactor: 1, sellingPriceAmount: "5000.00" },
          { unitName: "Box", conversionFactor: 10, sellingPriceAmount: "45000.00" },
        ],
      }),
    ).toBe("tidak ada → Strip (faktor 1, Rp 5.000,00), Box (faktor 10, Rp 45.000,00)");
    expect(formatFieldChange("unitsAdded", ["Box"])).toBe("Box");
  });
});

describe("historyFormat of an empty value", () => {
  it("shows an empty string like a missing value, not as nothing before the arrow", () => {
    expect(formatFieldChange("name", { from: "", to: "PPN" })).toBe("— → PPN");
    expect(formatFieldChange("phone", { from: null, to: "0821" })).toBe("— → 0821");
  });
});

describe("historyFormat of categories and units (the two small masters)", () => {
  it("labels the category set, and keeps the label of the free text of older rows", () => {
    expect(fieldLabel("categories")).toBe("Kategori");
    expect(fieldLabel("category")).toBe("Kategori");
    expect(fieldLabel("unitName.Tablet")).toBe("Nama satuan Tablet");
  });

  it("shows a category set as a list of names, and an empty set as nothing", () => {
    expect(formatFieldChange("categories", { from: [], to: ["Flu & Batuk", "Obat Bebas"] })).toBe(
      "tidak ada → Flu & Batuk, Obat Bebas",
    );
    expect(formatFieldChange("categories", { from: ["Obat Bebas"], to: [] })).toBe("Obat Bebas → tidak ada");
  });

  it("shows a row that moved to another unit of the master by both names", () => {
    expect(formatFieldChange("unitName.Tablet", { from: "Tablet", to: "Kapsul" })).toBe("Tablet → Kapsul");
  });

  it("shows the name and the status of a master entry, never the audit keys", () => {
    expect(formatFieldChange("name", { from: "Antibiotik", to: "Antibiotika" })).toBe("Antibiotik → Antibiotika");
    expect(formatFieldChange("isActive", { from: true, to: false })).toBe("Aktif → Nonaktif");
  });
});
