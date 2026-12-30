import { useProductCategoryOptions, useCreateProductCategory } from "@/features/masterdata/productCategories/hooks/useProductCategories";
import { useCreateUnit, useUnitOptions } from "@/features/masterdata/units/hooks/useUnits";
import { useCreateRack, useRackOptions } from "@/features/masterdata/racks/hooks/useRacks";
import type { ProductCategory, Rack, Unit } from "@/shared/api/types";
import { useAuth } from "@/shared/auth/AuthProvider";
import type { MasterFormValues } from "@/shared/components/masterFormSchema";

export type ProductFormQuickAdd = {
  /** Saves a new category from the quick-add dialog; absent without `ms.category.write`. */
  category?: (values: MasterFormValues) => Promise<ProductCategory>;
  /** Saves a new unit from the quick-add dialog; absent without `ms.unit.write`. */
  unit?: (values: MasterFormValues) => Promise<Unit>;
  /** Saves a new rack from the quick-add dialog; absent without `ms.rack.write`. */
  rack?: (values: MasterFormValues) => Promise<Rack>;
};

/**
 * useProductFormMasters loads the two masters the product form picks from, every
 * entry of each, and the quick-add calls the user may make. The create and edit
 * pages need `ms.category.read` and `ms.unit.read` for this (decided 2026-12-03);
 * the read-only detail does not, because it shows what the product itself carries.
 * A quick-add call exists only with the master's write permission, so the "+" is
 * never offered to someone the backend would refuse.
 */
export function useProductFormMasters() {
  const { hasPermission } = useAuth();
  const categories = useProductCategoryOptions();
  const units = useUnitOptions();
  const racks = useRackOptions();
  const createCategory = useCreateProductCategory();
  const createUnit = useCreateUnit();
  const createRack = useCreateRack();

  const quickAdd: ProductFormQuickAdd = {
    category: hasPermission("ms.category.write")
      ? (values) => createCategory.mutateAsync({ name: values.name })
      : undefined,
    unit: hasPermission("ms.unit.write") ? (values) => createUnit.mutateAsync({ name: values.name }) : undefined,
    rack: hasPermission("ms.rack.write") ? (values) => createRack.mutateAsync({ name: values.name }) : undefined,
  };

  return {
    categories: categories.items,
    units: units.items,
    racks: racks.items,
    quickAdd,
    isLoading: categories.isLoading || units.isLoading || racks.isLoading,
    isError: categories.isError || units.isError || racks.isError,
    error: categories.isError ? categories.error : units.isError ? units.error : racks.error,
    retry: () => {
      if (categories.isError) {
        void categories.refetch();
      }
      if (units.isError) {
        void units.refetch();
      }
      if (racks.isError) {
        void racks.refetch();
      }
    },
  };
}
