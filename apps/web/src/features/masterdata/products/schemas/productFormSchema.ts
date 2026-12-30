import { z } from "zod";

import type { CreateProductRequest, DrugClass } from "@/shared/api/types";
import { messageForCode } from "@/shared/errorMessages";

const PRODUCT_TYPES = ["drug", "medical_device", "general_goods"] as const;
const DRUG_CLASSES = [
  "otc",
  "limited_otc",
  "prescription",
  "oot",
  "psychotropic",
  "narcotic",
  "precursor",
] as const;

export const MONEY_PATTERN = /^\d+(\.\d{1,2})?$/;
export const QUANTITY_PATTERN = /^\d+(\.\d{1,4})?$/;
const MONEY_RULE = "Gunakan angka dengan maksimal dua angka di belakang koma.";
const QUANTITY_RULE = "Gunakan angka dengan maksimal empat angka di belakang koma.";

/** Controlled classes always force `requiresPrescription` (Needs APJ confirmation). */
export const CONTROLLED_DRUG_CLASSES: readonly DrugClass[] = [
  "prescription",
  "oot",
  "psychotropic",
  "narcotic",
  "precursor",
];

export function isDecimalString(value: string, decimals: number): boolean {
  if (value === "") {
    return true;
  }
  return new RegExp(`^\\d+(\\.\\d{1,${decimals}})?$`).test(value);
}

/** scaledDecimal compares two decimal strings without ever making them floats. */
function scaledDecimal(value: string, decimals: number): bigint {
  const [whole, fraction = ""] = value.split(".");
  return (
    BigInt(whole) * 10n ** BigInt(decimals) +
    BigInt(fraction.padEnd(decimals, "0").slice(0, decimals) || "0")
  );
}

/** The most categories one product may have (decided 2026-12-03; the API enforces it too). */
export const MAX_CATEGORIES = 3;

const unitSchema = z.object({
  id: z.string().optional(),
  /** The id of an entry of the unit master (Satuan); the name lives in the master, not on the row. */
  unitId: z.string().min(1, "Satuan wajib dipilih."),
  conversionFactor: z
    .number({ error: "Faktor konversi harus berupa angka bulat." })
    .int("Faktor konversi harus bilangan bulat.")
    .min(1, "Faktor konversi minimal 1."),
  sellingPriceAmount: z.string().regex(MONEY_PATTERN, MONEY_RULE),
});

/**
 * productFormSchema holds every field of the form. Cross-field
 * rules add issues at the exact unit row or field, so the form can show the
 * message next to the control that caused it.
 */
export const productFormSchema = z
  .object({
    code: z.string().trim().min(1, "SKU wajib diisi."),
    name: z.string().trim().min(1, "Nama produk wajib diisi."),
    manufacturer: z.string(),
    productType: z.enum(PRODUCT_TYPES),
    drugClass: z.union([z.enum(DRUG_CLASSES), z.literal("")]),
    requiresPrescription: z.boolean(),
    tracksBatch: z.boolean(),
    barcode: z.string(),
    taxRuleId: z.string(),
    referenceCostAmount: z.string().regex(MONEY_PATTERN, MONEY_RULE),
    hetAmount: z.string(),
    minStock: z.string(),
    maxStock: z.string(),
    buyPeriodDays: z.number({ error: "Periode beli harus berupa angka bulat." }).int("Periode beli harus bilangan bulat.").min(0, "Periode beli tidak boleh negatif."),
    activeIngredient: z.string(),
    dosageForm: z.string(),
    categoryIds: z
      .array(z.string())
      .max(MAX_CATEGORIES, `Satu produk paling banyak punya ${MAX_CATEGORIES} kategori.`),
    rackId: z.string(),
    isSold: z.boolean(),
    registrationNumber: z.string(),
    indication: z.string(),
    notes: z.string(),
    units: z.array(unitSchema).min(1, "Produk harus memiliki minimal satu satuan."),
  })
  .superRefine((values, ctx) => {
    const issue = (path: Array<string | number>, message: string) =>
      ctx.addIssue({ code: "custom", path, message });

    if (!isDecimalString(values.hetAmount, 2)) {
      issue(["hetAmount"], MONEY_RULE);
    }
    if (!isDecimalString(values.minStock, 4)) {
      issue(["minStock"], QUANTITY_RULE);
    }
    if (!isDecimalString(values.maxStock, 4)) {
      issue(["maxStock"], QUANTITY_RULE);
    }
    if (
      values.minStock &&
      values.maxStock &&
      scaledDecimal(values.maxStock, 4) < scaledDecimal(values.minStock, 4)
    ) {
      issue(["maxStock"], "Stok maksimal tidak boleh lebih kecil dari stok minimal.");
    }
    if (values.hetAmount && values.productType === "general_goods") {
      issue(["hetAmount"], "HET hanya berlaku untuk Obat dan Alat kesehatan.");
    }
    if (values.hetAmount && isDecimalString(values.hetAmount, 2)) {
      values.units.forEach((unit, index) => {
        if (
          Number.isInteger(unit.conversionFactor) &&
          isDecimalString(unit.sellingPriceAmount, 2) &&
          scaledDecimal(unit.sellingPriceAmount, 2) >
            scaledDecimal(values.hetAmount, 2) * BigInt(unit.conversionFactor)
        ) {
          issue(["units", index, "sellingPriceAmount"], messageForCode("PRICE_EXCEEDS_HET"));
        }
      });
    }
    if (values.productType === "drug" && values.drugClass === "") {
      issue(["drugClass"], "Golongan obat wajib diisi untuk Obat.");
    }
    if (CONTROLLED_DRUG_CLASSES.includes(values.drugClass as DrugClass)) {
      if (!values.requiresPrescription) {
        issue(["requiresPrescription"], "Golongan obat ini mewajibkan resep.");
      }
    }

    if (new Set(values.categoryIds).size !== values.categoryIds.length) {
      issue(["categoryIds"], "Kategori yang sama tidak boleh dipilih dua kali.");
    }

    const seenUnits = new Set<string>();
    const seenFactors = new Set<number>();
    let smallest = 0;
    values.units.forEach((unit, index) => {
      if (unit.unitId) {
        if (seenUnits.has(unit.unitId)) {
          issue(["units", index, "unitId"], messageForCode("UNIT_NAME_DUPLICATE"));
        }
        seenUnits.add(unit.unitId);
      }
      if (unit.conversionFactor === 1) {
        smallest += 1;
      } else if (seenFactors.has(unit.conversionFactor)) {
        issue(["units", index, "conversionFactor"], "Faktor konversi sudah dipakai satuan lain.");
      }
      seenFactors.add(unit.conversionFactor);
    });
    if (smallest === 0 && values.units.length > 0) {
      issue(["units", 0, "conversionFactor"], "Harus ada satu satuan dengan faktor 1.");
    }
    if (smallest > 1) {
      values.units.forEach((unit, index) => {
        if (unit.conversionFactor === 1) {
          issue(["units", index, "conversionFactor"], "Hanya boleh ada satu satuan terkecil.");
        }
      });
    }
  });

export type ProductFormValues = z.infer<typeof productFormSchema>;
export type ProductUnitFormValue = ProductFormValues["units"][number];

export const defaultProductFormValues: ProductFormValues = {
  code: "",
  name: "",
  manufacturer: "",
  productType: "drug",
  drugClass: "",
  requiresPrescription: false,
  tracksBatch: false,
  barcode: "",
  taxRuleId: "",
  referenceCostAmount: "0.00",
  hetAmount: "",
  minStock: "",
  maxStock: "",
  buyPeriodDays: 0,
  activeIngredient: "",
  dosageForm: "",
  categoryIds: [],
  rackId: "",
  isSold: true,
  registrationNumber: "",
  indication: "",
  notes: "",
  units: [{ unitId: "", conversionFactor: 1, sellingPriceAmount: "0.00" }],
};

/** toProductRequest turns the form state into the API's decimal-string body. */
export function toProductRequest(values: ProductFormValues): CreateProductRequest {
  return {
    code: values.code,
    name: values.name,
    manufacturer: values.manufacturer || undefined,
    productType: values.productType,
    drugClass: values.drugClass || undefined,
    requiresPrescription: values.requiresPrescription,
    tracksBatch: values.tracksBatch,
    barcode: values.barcode || undefined,
    taxRuleId: values.taxRuleId || undefined,
    referenceCostAmount: values.referenceCostAmount,
    hetAmount: values.hetAmount || undefined,
    minStock: values.minStock || undefined,
    maxStock: values.maxStock || undefined,
    buyPeriodDays: values.buyPeriodDays,
    activeIngredient: values.activeIngredient || undefined,
    dosageForm: values.dosageForm || undefined,
    categoryIds: values.categoryIds,
    rackId: values.rackId || undefined,
    isSold: values.isSold,
    registrationNumber: values.registrationNumber || undefined,
    indication: values.indication || undefined,
    notes: values.notes || undefined,
    units: values.units.map((unit) => ({
      ...(unit.id ? { id: unit.id } : {}),
      unitId: unit.unitId,
      conversionFactor: unit.conversionFactor,
      sellingPriceAmount: unit.sellingPriceAmount,
    })),
  };
}
