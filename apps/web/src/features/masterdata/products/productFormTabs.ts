/** The tabs of the product form, in the order shown (docs/modules/masterdata.md, Screens). */
export const PRODUCT_TABS = [
  { id: "units", label: "Satuan & harga" },
  { id: "purchase", label: "Pembelian & stok" },
  { id: "details", label: "Detail" },
] as const;

export type ProductTabId = (typeof PRODUCT_TABS)[number]["id"];

/**
 * The tab that holds each form field, for the error count on a tab. The fields above the tabs
 * (type, name, SKU, drug class, categories, selling status) are always on screen; they count in
 * the first tab so a failed save still has a visible place to point at.
 */
const FIELD_TAB: Record<string, ProductTabId> = {
  productType: "units",
  name: "units",
  code: "units",
  drugClass: "units",
  categoryIds: "units",
  isSold: "units",
  units: "units",
  referenceCostAmount: "units",
  hetAmount: "units",
  taxRuleId: "purchase",
  tracksBatch: "purchase",
  minStock: "purchase",
  maxStock: "purchase",
  buyPeriodDays: "purchase",
  manufacturer: "details",
  barcode: "details",
  activeIngredient: "details",
  dosageForm: "details",
  registrationNumber: "details",
  rack: "details",
  requiresPrescription: "details",
  indication: "details",
  notes: "details",
};

export function tabForField(field: string): ProductTabId {
  return FIELD_TAB[field] ?? "details";
}

/**
 * Counts the fields with an error in each tab, so a tab can say "2 kolom perlu
 * diperbaiki" even while another tab is on show. Each failed field of a unit row
 * counts once, in the tab that shows the units; the form-level `root` message
 * belongs to no tab.
 */
export function problemsByTab(errors: Record<string, unknown>): Record<ProductTabId, number> {
  const counts: Record<ProductTabId, number> = { units: 0, purchase: 0, details: 0 };
  for (const [field, error] of Object.entries(errors)) {
    if (field === "root" || !error) {
      continue;
    }
    if (field === "units" && Array.isArray(error)) {
      for (const row of error) {
        counts.units += Object.keys((row ?? {}) as Record<string, unknown>).length;
      }
      const hasOwnMessage =
        typeof (error as unknown as { message?: unknown }).message === "string";
      counts.units += hasOwnMessage ? 1 : 0;
      continue;
    }
    counts[tabForField(field)] += 1;
  }
  return counts;
}
