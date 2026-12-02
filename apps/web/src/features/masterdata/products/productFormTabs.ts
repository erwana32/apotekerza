/** The tabs of the product form, in the order shown (docs/modules/masterdata.md, Screens). */
export const PRODUCT_TABS = [
  { id: "general", label: "Umum" },
  { id: "price", label: "Harga & pembelian" },
  { id: "more", label: "Informasi tambahan" },
] as const;

export type ProductTabId = (typeof PRODUCT_TABS)[number]["id"];

/** The tab that holds each form field. A field not listed here is in "Informasi tambahan". */
const FIELD_TAB: Record<string, ProductTabId> = {
  productType: "general",
  name: "general",
  manufacturer: "general",
  code: "general",
  barcode: "general",
  taxRuleId: "general",
  tracksBatch: "general",
  units: "general",
  referenceCostAmount: "price",
  hetAmount: "price",
  minStock: "price",
  maxStock: "price",
  buyPeriodDays: "price",
};

export function tabForField(field: string): ProductTabId {
  return FIELD_TAB[field] ?? "more";
}

/**
 * Counts the fields with an error in each tab, so a tab can say "2 kolom perlu
 * diperbaiki" even while another tab is on show. Each failed field of a unit row counts
 * once, in the tab that shows it; the form-level `root` message belongs to no tab.
 */
export function problemsByTab(errors: Record<string, unknown>): Record<ProductTabId, number> {
  const counts: Record<ProductTabId, number> = { general: 0, price: 0, more: 0 };
  for (const [field, error] of Object.entries(errors)) {
    if (field === "root" || !error) {
      continue;
    }
    if (field === "units" && Array.isArray(error)) {
      // A unit row can fail in the Satuan section (name, factor) or in the price
      // table (selling price); each failed field counts in the tab that shows it.
      for (const row of error) {
        const failed = Object.keys((row ?? {}) as Record<string, unknown>);
        counts.general += failed.filter((key) => key !== "sellingPriceAmount").length;
        counts.price += failed.filter((key) => key === "sellingPriceAmount").length;
      }
      const hasOwnMessage =
        typeof (error as unknown as { message?: unknown }).message === "string";
      counts.general += hasOwnMessage ? 1 : 0;
      continue;
    }
    counts[tabForField(field)] += 1;
  }
  return counts;
}
