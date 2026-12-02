import type { Product, ProductUnit } from "@/shared/api/types";

/** The smallest unit has conversion factor 1 and carries stock and cost. */
export function smallestUnit(units: ProductUnit[]): ProductUnit | undefined {
  return units.find((unit) => unit.conversionFactor === 1);
}

/** Tiered units are shown from the largest factor to the smallest. */
export function orderedUnits(units: ProductUnit[]): ProductUnit[] {
  return [...units].sort((left, right) => right.conversionFactor - left.conversionFactor);
}

/** "Semua satuan" column: e.g. "Box > Strip > Tablet". */
export function allUnitsLabel(units: ProductUnit[]): string {
  return orderedUnits(units)
    .map((unit) => unit.unitName)
    .join(" > ");
}

/** "Harga jual utama" is the selling price of the factor-1 unit. */
export function mainSellingPrice(product: Product): string | undefined {
  return smallestUnit(product.units)?.sellingPriceAmount;
}
