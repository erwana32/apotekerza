import type { Product } from "@/shared/api/types";

import { defaultProductFormValues, type ProductFormValues } from "./schemas/productFormSchema";

/** productToFormValues maps a fetched product onto the form's decimal strings. */
export function productToFormValues(product: Product): ProductFormValues {
  return {
    ...defaultProductFormValues,
    code: product.code,
    name: product.name,
    manufacturer: product.manufacturer ?? "",
    productType: product.productType,
    drugClass: product.drugClass ?? "",
    requiresPrescription: product.requiresPrescription,
    tracksBatch: product.tracksBatch,
    barcode: product.barcode ?? "",
    taxRuleId: product.taxRuleId ?? "",
    referenceCostAmount: product.referenceCostAmount,
    hetAmount: product.hetAmount ?? "",
    minStock: product.minStock ?? "",
    maxStock: product.maxStock ?? "",
    buyPeriodDays: product.buyPeriodDays,
    activeIngredient: product.activeIngredient ?? "",
    dosageForm: product.dosageForm ?? "",
    categoryIds: product.categories.map((category) => category.id),
    rackId: product.rack?.id ?? "",
    isSold: product.isSold,
    registrationNumber: product.registrationNumber ?? "",
    indication: product.indication ?? "",
    notes: product.notes ?? "",
    units: product.units.map((unit) => ({
      id: unit.id,
      unitId: unit.unitId,
      conversionFactor: unit.conversionFactor,
      sellingPriceAmount: unit.sellingPriceAmount,
    })),
  };
}
