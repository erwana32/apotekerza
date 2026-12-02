import type { ProductType } from "@/shared/api/types";
import { describe, expect, it } from "vitest";

import { generateSku } from "./generateSku";

/** Cases supplied by the developer after testing the reference system. */
const cases: Array<{ type: ProductType; name: string; expected: string }> = [
  { type: "medical_device", name: "Zigafram Telmax 10 mg", expected: "AK-ZIGTEL10MG" },
  { type: "drug", name: "Paracetamol 500 mg", expected: "OB-PAR500MG" },
  { type: "drug", name: "Paracetamol 500mg", expected: "OB-PAR500MG" },
  { type: "drug", name: "Paracetamol 50", expected: "OB-PAR50" },
  { type: "drug", name: "Vitamin C 100 mg", expected: "OB-VITC100MG" },
  { type: "drug", name: "Vitamin C 1000 mg", expected: "OB-VITC1000MG" },
  {
    type: "drug",
    name: "Amoxicillin Trihydrate Forte 500 mg Kapsul",
    expected: "OB-AMOTRIFOR500MG",
  },
  { type: "drug", name: "Obat Batuk (Sirup) 60 ml", expected: "OB-OBABATSIR60ML" },
  { type: "drug", name: "Dexamethasone 0,5 mg", expected: "OB-DEX05MG" },
  { type: "drug", name: "Cétirizine 10 mg", expected: "OB-CET10MG" },
  { type: "general_goods", name: "Masker", expected: "UM-MAS" },
  { type: "drug", name: "---", expected: "" },
];

describe("generateSku", () => {
  it.each(cases)("generates $expected from $type / $name", ({ type, name, expected }) => {
    expect(generateSku(type, name)).toBe(expected);
  });

  it("removes a dot between two digits but keeps the whole digit token", () => {
    expect(generateSku("drug", "Obat 1.000 mg")).toBe("OB-OBA1000MG");
  });

  it("normalises the SKU to upper case with the type prefix", () => {
    expect(generateSku("medical_device", "zigafram telmax 10 mg")).toBe("AK-ZIGTEL10MG");
  });
});
