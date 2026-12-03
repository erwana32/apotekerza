import { useProductCategoryOptions } from "@/features/masterdata/productCategories/hooks/useProductCategories";
import { messageForError } from "@/shared/errorMessages";
import { Button } from "@/shared/ui/Button";
import { FieldError } from "@/shared/ui/FieldMessage";
import { Label } from "@/shared/ui/Label";
import { Select } from "@/shared/ui/Select";

export type CategoryChoice = { id: string; name: string };

/**
 * ProductCategoryFilter is the "Kategori" field of the product list's Filter
 * dialog. It loads the categories itself, so they are fetched only when the dialog
 * is opened, and the list page renders it only for a user who may read categories.
 * It offers every category, inactive ones too: products keep an inactive category,
 * so filtering by one is still meaningful. The page keeps the chosen name for the
 * chip, so it never needs this list again.
 */
export function ProductCategoryFilter({
  value,
  onChange,
}: {
  /** The chosen category id, or "" for all. */
  value: string;
  onChange: (category: CategoryChoice | null) => void;
}) {
  const categories = useProductCategoryOptions();

  return (
    <div>
      <Label htmlFor="product-category-filter">Kategori</Label>
      <Select
        id="product-category-filter"
        className="mt-1"
        value={value}
        disabled={categories.isLoading}
        onChange={(event) => {
          const chosen = categories.items.find((category) => category.id === event.target.value);
          onChange(chosen ? { id: chosen.id, name: chosen.name } : null);
        }}
      >
        <option value="">{categories.isLoading ? "Memuat kategori…" : "Semua"}</option>
        {categories.items.map((category) => (
          <option key={category.id} value={category.id}>
            {category.isActive ? category.name : `${category.name} (nonaktif)`}
          </option>
        ))}
      </Select>
      {categories.isError && (
        <div className="mt-1 flex items-center gap-2">
          <FieldError>{messageForError(categories.error)}</FieldError>
          <Button variant="ghost" size="sm" onClick={() => void categories.refetch()}>
            Coba lagi
          </Button>
        </div>
      )}
    </div>
  );
}
