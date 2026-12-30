import { FieldError } from "@/shared/ui/FieldMessage";
import { MoneyInput } from "@/shared/ui/MoneyInput";

import { isInvertedRange, type PriceRange } from "../priceRange";

export type PriceRangeFilterProps = {
  id: string;
  /** For example "Harga jual". */
  label: string;
  value: PriceRange;
  onChange: (value: PriceRange) => void;
};

/** PriceRangeFilter is one "from – to" pair of the product list's Filter dialog. */
export function PriceRangeFilter({ id, label, value, onChange }: PriceRangeFilterProps) {
  const inverted = isInvertedRange(value);
  const describedBy = inverted ? `${id}-error` : undefined;
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-ink">{label}</legend>
      <div className="mt-1 flex items-center gap-2">
        <MoneyInput
          aria-label={`${label} dari`}
          aria-describedby={describedBy}
          aria-invalid={inverted}
          className="min-w-0 flex-1"
          value={value.min}
          allowEmpty
          onValueChange={(min) => onChange({ ...value, min })}
        />
        <span aria-hidden="true" className="text-ink-muted">
          –
        </span>
        <MoneyInput
          aria-label={`${label} sampai`}
          aria-describedby={describedBy}
          aria-invalid={inverted}
          className="min-w-0 flex-1"
          value={value.max}
          allowEmpty
          onValueChange={(max) => onChange({ ...value, max })}
        />
      </div>
      {inverted && <FieldError id={`${id}-error`}>Batas bawah lebih besar dari batas atas.</FieldError>}
    </fieldset>
  );
}
