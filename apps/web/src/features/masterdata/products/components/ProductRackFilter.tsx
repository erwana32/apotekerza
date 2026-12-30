import { useRackOptions } from "@/features/masterdata/racks/hooks/useRacks";
import { messageForError } from "@/shared/errorMessages";
import { Button } from "@/shared/ui/Button";
import { FieldError } from "@/shared/ui/FieldMessage";
import { Label } from "@/shared/ui/Label";
import { Select } from "@/shared/ui/Select";

export type RackChoice = { id: string; name: string };

/**
 * ProductRackFilter is the "Rak" field of the product list's Filter dialog. It
 * loads the racks itself, so they are fetched only when the dialog is opened,
 * and the list page renders it only for a user who may read racks. It offers
 * every rack, inactive ones too: products keep an inactive rack, so filtering
 * by one is still meaningful. The page keeps the chosen name for the chip, so
 * it never needs this list again.
 */
export function ProductRackFilter({
  value,
  onChange,
}: {
  /** The chosen rack id, or "" for all. */
  value: string;
  onChange: (rack: RackChoice | null) => void;
}) {
  const racks = useRackOptions();

  return (
    <div>
      <Label htmlFor="product-rack-filter">Rak</Label>
      <Select
        id="product-rack-filter"
        className="mt-1"
        value={value}
        disabled={racks.isLoading}
        onChange={(event) => {
          const chosen = racks.items.find((rack) => rack.id === event.target.value);
          onChange(chosen ? { id: chosen.id, name: chosen.name } : null);
        }}
      >
        <option value="">{racks.isLoading ? "Memuat rak…" : "Semua"}</option>
        {racks.items.map((rack) => (
          <option key={rack.id} value={rack.id}>
            {rack.isActive ? rack.name : `${rack.name} (nonaktif)`}
          </option>
        ))}
      </Select>
      {racks.isError && (
        <div className="mt-1 flex items-center gap-2">
          <FieldError>{messageForError(racks.error)}</FieldError>
          <Button variant="ghost" size="sm" onClick={() => void racks.refetch()}>
            Coba lagi
          </Button>
        </div>
      )}
    </div>
  );
}
