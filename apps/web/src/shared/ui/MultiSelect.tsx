import { X } from "lucide-react";
import { useRef, type ReactNode } from "react";

import { cn } from "@/shared/cn";
import { EMPTY_PLACEHOLDER } from "@/shared/format";

import { Select } from "./Select";

export type MultiSelectOption = {
  id: string;
  name: string;
  /** An inactive entry is shown on a record that already has it, but is never offered again. */
  isActive?: boolean;
};

export type MultiSelectProps = {
  /** The id of the select, for the `Label` above it. */
  id: string;
  /** What is chosen, singular, lower case: "kategori". It names the placeholder and each remove button. */
  itemNoun: string;
  /** Every entry known to the form, including inactive ones the record already has. */
  options: MultiSelectOption[];
  /** The chosen ids, in the order chosen. */
  value: string[];
  onChange: (value: string[]) => void;
  /** The most entries that may be chosen; at the limit the select is disabled. */
  max?: number;
  /** Show the chosen entries as values, with no select and no remove buttons. */
  readOnly?: boolean;
  invalid?: boolean;
  describedBy?: string;
  /** A control beside the select, such as the quick-add "+". */
  action?: ReactNode;
  className?: string;
};

/**
 * MultiSelect picks several entries of a small list: a native select that offers
 * the entries not yet chosen, and one chip for each chosen entry with a button to
 * remove it. Native is accessible and keyboard-safe, so the browser keeps its menu
 * and typeahead; each chip's button is a real button, reachable with Tab and
 * pressed with Enter or Space. State is a word on the chip, never colour alone
 * ("nonaktif"). Read-only it shows the chips alone, or a dash when nothing is chosen.
 */
export function MultiSelect({
  id,
  itemNoun,
  options,
  value,
  onChange,
  max,
  readOnly = false,
  invalid = false,
  describedBy,
  action,
  className,
}: MultiSelectProps) {
  const select = useRef<HTMLSelectElement>(null);
  const byId = new Map(options.map((option) => [option.id, option]));
  const atLimit = max !== undefined && value.length >= max;
  const addable = options.filter((option) => !value.includes(option.id) && option.isActive !== false);

  const chips =
    value.length > 0 ? (
      <ul aria-label={`${itemNoun} terpilih`} className="flex flex-wrap gap-1.5">
        {value.map((chosen) => {
          const option = byId.get(chosen);
          const name = option?.name ?? "tidak dikenal";
          return (
            <li
              key={chosen}
              className="inline-flex items-center gap-1 rounded-full bg-brand-blue-tint py-0.5 pr-1 pl-2.5 text-xs font-medium text-brand-blue-dark"
            >
              <span>{name}</span>
              {option?.isActive === false && <span className="font-normal text-ink-muted">· nonaktif</span>}
              {readOnly ? (
                <span className="pr-1.5" />
              ) : (
                <button
                  type="button"
                  aria-label={`Hapus ${itemNoun} ${name}`}
                  className="inline-flex size-5 items-center justify-center rounded-full hover:bg-brand-pink-tint focus-visible:outline-2 focus-visible:outline-brand-blue-dark"
                  onClick={() => {
                    onChange(value.filter((id) => id !== chosen));
                    select.current?.focus();
                  }}
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    ) : null;

  if (readOnly) {
    return (
      <div className={cn("flex min-h-8 items-center border-b border-line-strong", className)}>
        {chips ?? <span className="text-sm text-ink">{EMPTY_PLACEHOLDER}</span>}
      </div>
    );
  }

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center gap-2">
        <Select
          ref={select}
          id={id}
          className="min-w-0 flex-1"
          value=""
          disabled={atLimit}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onChange={(event) => {
            const chosen = event.target.value;
            if (chosen && !value.includes(chosen)) {
              onChange([...value, chosen]);
            }
          }}
        >
          <option value="">{atLimit ? `Sudah ${max} ${itemNoun}` : `Pilih ${itemNoun}…`}</option>
          {addable.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </Select>
        {action}
      </div>
      {chips}
    </div>
  );
}
