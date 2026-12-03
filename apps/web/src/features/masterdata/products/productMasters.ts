import type { Product } from "@/shared/api/types";
import { EMPTY_PLACEHOLDER } from "@/shared/format";

/**
 * One entry of the category or unit master as the product form offers it. The
 * generated `ProductCategory` and `Unit` satisfy it, so the lists loaded from the
 * masters go straight in.
 */
export type MasterOption = {
  id: string;
  name: string;
  isActive: boolean;
};

/**
 * mergeOptions adds the entries saved by the quick-add "+" to the entries loaded
 * from the master, so the new entry is selectable at once, before the list has been
 * refreshed. An entry that is in both lists is kept once, from the loaded list.
 */
export function mergeOptions(loaded: MasterOption[], added: MasterOption[]): MasterOption[] {
  const known = new Set(loaded.map((option) => option.id));
  return [...loaded, ...added.filter((option) => !known.has(option.id))];
}

/**
 * mastersFromProduct is what the read-only detail knows without loading the
 * masters: the categories and the units the product itself carries. A viewer who
 * may read products but not the masters can therefore still open one.
 */
export function mastersFromProduct(product: Product): { categories: MasterOption[]; units: MasterOption[] } {
  return {
    categories: product.categories.map((category) => ({ id: category.id, name: category.name, isActive: true })),
    units: product.units.map((unit) => ({ id: unit.unitId, name: unit.unitName, isActive: true })),
  };
}

/** The categories of a product as one line ("Flu & Batuk, Obat Bebas"), or a dash when it has none. */
export function categoriesLabel(categories: { name: string }[]): string {
  return categories.length === 0 ? EMPTY_PLACEHOLDER : categories.map((category) => category.name).join(", ");
}
