import { Fragment, useState, type ReactNode } from "react";
import { Controller, type Control, type UseFormRegister } from "react-hook-form";
import { Plus, Trash2 } from "lucide-react";

import { formatMoney } from "@/shared/format";
import { Button } from "@/shared/ui/Button";
import { FieldError, FieldHint } from "@/shared/ui/FieldMessage";
import { Input } from "@/shared/ui/Input";
import { MoneyInput } from "@/shared/ui/MoneyInput";
import { QuickAddButton } from "@/shared/components/QuickAddButton";
import { Select } from "@/shared/ui/Select";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/shared/ui/Table";
import { Tooltip } from "@/shared/ui/Tooltip";

import {
  centsToDecimal,
  formatScaledPercent,
  markupScaled,
  marginScaled,
  parsePercent,
  priceFromMargin,
  priceFromMarkup,
  toCents,
} from "../productMargin";
import type { MasterOption } from "../productMasters";
import { MONEY_PATTERN, type ProductFormValues } from "../schemas/productFormSchema";

type PercentFieldProps = {
  label: string;
  value: string;
  disabled: boolean;
  onChange: (text: string) => void;
  onBlur: () => void;
};

/** A percent box with a fixed "%" at its right edge; the comma is the decimal mark. */
function PercentField({ label, value, disabled, onChange, onBlur }: PercentFieldProps) {
  return (
    <div className="relative">
      <Input
        aria-label={label}
        inputMode="decimal"
        autoComplete="off"
        disabled={disabled}
        className="pr-8 text-right tabular-nums"
        value={value}
        onFocus={(event) => event.target.select()}
        onChange={(event) => onChange(event.target.value.replace(/[^\d,.-]/g, ""))}
        onBlur={onBlur}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-ink-muted"
      >
        %
      </span>
    </div>
  );
}

/** A factor that is not a whole number of at least 1 (still being typed, or invalid) counts as 1; the form shows its own error. */
function wholeFactor(factor: number): bigint {
  return Number.isInteger(factor) && factor >= 1 ? BigInt(factor) : 1n;
}

type Edit = { field: "margin" | "markup"; text: string } | null;

type MarginCellsProps = {
  index: number;
  label: string;
  price: string;
  costCents: bigint;
  readOnly: boolean;
  control: Control<ProductFormValues>;
  /** The selling-price error of this row, shown under the price. */
  error?: string;
  onPriceChange: (index: number, value: string) => void;
};

/** The price and the derived columns of one unit row, shown when "Lihat margin" is on. */
function MarginCells({ index, label, price, costCents, readOnly, control, error, onPriceChange }: MarginCellsProps) {
  // While one percent box is being typed in it keeps the user's own text; the
  // other one, and the price, follow it. Otherwise both are shown from the price.
  const [edit, setEdit] = useState<Edit>(null);
  const priceCents = MONEY_PATTERN.test(price) ? toCents(price) : 0n;
  const noCost = costCents === 0n;
  const marginText =
    edit?.field === "margin" ? edit.text : formatScaledPercent(marginScaled(priceCents, costCents));
  const markupText =
    edit?.field === "markup" ? edit.text : formatScaledPercent(markupScaled(priceCents, costCents));

  const typed = (field: "margin" | "markup", text: string) => {
    setEdit({ field, text });
    const percent = parsePercent(text);
    if (percent === null) {
      return;
    }
    const next =
      field === "margin" ? priceFromMargin(costCents, percent) : priceFromMarkup(costCents, percent);
    if (next !== null && next >= 0n) {
      onPriceChange(index, centsToDecimal(next));
    }
  };

  return (
    <>
      <TableCell className="min-w-44 whitespace-nowrap">
        <Controller
          control={control}
          name={`units.${index}.sellingPriceAmount`}
          render={({ field }) => (
            <MoneyInput
              aria-label={`Harga jual ${label}`}
              aria-describedby={error ? `unit-price-error-${index}` : undefined}
              disabled={readOnly}
              invalid={Boolean(error)}
              value={field.value}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
            />
          )}
        />
        {error && (
          <FieldError id={`unit-price-error-${index}`}>
            {error}
          </FieldError>
        )}
      </TableCell>
      <TableCell className="text-right tabular-nums whitespace-nowrap">{formatMoney(centsToDecimal(costCents))}</TableCell>
      <TableCell className="text-right tabular-nums whitespace-nowrap">
        {priceCents === 0n ? "-" : formatMoney(centsToDecimal(priceCents - costCents))}
      </TableCell>
      <TableCell className="min-w-28 whitespace-nowrap">
        <PercentField
          label={`% Margin ${label}`}
          value={marginText}
          disabled={readOnly || noCost}
          onChange={(text) => typed("margin", text)}
          onBlur={() => setEdit(null)}
        />
      </TableCell>
      <TableCell className="min-w-28 whitespace-nowrap">
        <PercentField
          label={`% Markup ${label}`}
          value={markupText}
          disabled={readOnly || noCost}
          onChange={(text) => typed("markup", text)}
          onBlur={() => setEdit(null)}
        />
      </TableCell>
    </>
  );
}

export type UnitMarginTableProps = {
  /** The ids from `useFieldArray`, used as stable React keys when rows move. */
  fields: Array<{ id: string }>;
  units: ProductFormValues["units"];
  /** The name of each unit row, by index, read from the unit master ("" while no unit is chosen). */
  unitNames: string[];
  /** The active units no other row uses, plus a row's own unit even when deactivated. */
  unitsForRow: (index: number) => MasterOption[];
  /** The name of the row with factor 1, or "satuan terkecil" while it has none. */
  smallestName: string;
  /** The reference cost per smallest unit, a decimal string. */
  referenceCost: string;
  readOnly: boolean;
  smallestUnitLocked: boolean;
  control: Control<ProductFormValues>;
  register: UseFormRegister<ProductFormValues>;
  unitErrors: (string | undefined)[];
  factorErrors: (string | undefined)[];
  priceErrors: (string | undefined)[];
  listError?: string;
  /** Show the cost, profit, margin and markup columns; the two-way calculator lives in them. */
  showMargin: boolean;
  quickAddUnit?: (row: number) => void;
  onRemove: (index: number) => void;
  onAdd: () => void;
  onPriceChange: (index: number, value: string) => void;
  /** The "Buat satuan pertama" note when the master is empty. */
  emptyMasterHint?: ReactNode;
};

/**
 * The "Satuan & harga" table: one row holds a unit, its factor and its own selling price,
 * so a minimal product needs no tab switch. With "Lihat margin" on, the row also shows the
 * cost (reference cost times the factor), the profit, and the margin and markup percent.
 * Change the price, the margin or the markup and the other two follow. Margin is profit over
 * the selling price; markup is profit over the cost. All arithmetic is BigInt cents. Only
 * the selling price is saved: margin and markup help set it and are never sent to the API.
 */
export function UnitMarginTable({
  fields,
  units,
  unitNames,
  unitsForRow,
  smallestName,
  referenceCost,
  readOnly,
  smallestUnitLocked,
  control,
  register,
  unitErrors,
  factorErrors,
  priceErrors,
  listError,
  showMargin,
  quickAddUnit,
  onRemove,
  onAdd,
  onPriceChange,
  emptyMasterHint,
}: UnitMarginTableProps) {
  const referenceCents = MONEY_PATTERN.test(referenceCost) ? toCents(referenceCost) : 0n;
  const columns = showMargin ? 9 : 4;
  return (
    <>
      <Table className={showMargin ? "min-w-[56rem]" : undefined}>
        <TableHead>
          <TableRow>
            <TableHeaderCell>Satuan</TableHeaderCell>
            <TableHeaderCell>Faktor</TableHeaderCell>
            <TableHeaderCell>Harga jual</TableHeaderCell>
            {showMargin && (
              <>
                <TableHeaderCell className="text-right">Harga pokok</TableHeaderCell>
                <TableHeaderCell className="text-right">Laba</TableHeaderCell>
                <TableHeaderCell>
                  <Tooltip content="Margin: laba dibagi harga jual." side="top">
                    <span tabIndex={0}>% Margin</span>
                  </Tooltip>
                </TableHeaderCell>
                <TableHeaderCell>
                  <Tooltip content="Markup: laba dibagi harga pokok." side="top">
                    <span tabIndex={0}>% Markup</span>
                  </Tooltip>
                </TableHeaderCell>
              </>
            )}
            <TableHeaderCell>
              <span className="sr-only">Aksi</span>
            </TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {fields.map((field, index) => {
            const isSmallest = index === 0;
            const label = isSmallest ? "terkecil" : `tingkat ${index + 1}`;
            const unitName = unitNames[index] ?? "";
            const locked = isSmallest && smallestUnitLocked;
            const factor = units[index]?.conversionFactor;
            return (
              <Fragment key={field.id}>
                <TableRow>
                  <TableCell className="min-w-56">
                    <div className="flex items-center gap-2">
                      <Select
                        className="min-w-0 flex-1"
                        aria-label={`Satuan ${label}`}
                        disabled={readOnly || locked}
                        aria-invalid={Boolean(unitErrors[index]) || undefined}
                        aria-describedby={unitErrors[index] ? `unit-select-error-${index}` : undefined}
                        {...register(`units.${index}.unitId`)}
                      >
                        <option value="">Pilih satuan…</option>
                        {unitsForRow(index).map((option) => (
                          <option key={option.id} value={option.id}>
                            {option.name}
                          </option>
                        ))}
                      </Select>
                      {!readOnly && !locked && quickAddUnit && (
                        <QuickAddButton noun="satuan" onClick={() => quickAddUnit(index)} />
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      min={1}
                      step={1}
                      className="w-20"
                      aria-label={`Faktor konversi ${label}`}
                      disabled={readOnly || isSmallest}
                      invalid={Boolean(factorErrors[index])}
                      aria-describedby={factorErrors[index] ? `unit-factor-error-${index}` : undefined}
                      {...register(`units.${index}.conversionFactor`, { valueAsNumber: true })}
                    />
                  </TableCell>
                  {showMargin ? (
                    <MarginCells
                      index={index}
                      label={label}
                      price={units[index]?.sellingPriceAmount ?? "0.00"}
                      costCents={referenceCents * wholeFactor(factor)}
                      readOnly={readOnly}
                      control={control}
                      error={priceErrors[index]}
                      onPriceChange={onPriceChange}
                    />
                  ) : (
                    <TableCell className="min-w-44 whitespace-nowrap">
                      <Controller
                        control={control}
                        name={`units.${index}.sellingPriceAmount`}
                        render={({ field: priceField }) => (
                          <MoneyInput
                            aria-label={`Harga jual ${label}`}
                            aria-describedby={priceErrors[index] ? `unit-price-error-${index}` : undefined}
                            disabled={readOnly}
                            invalid={Boolean(priceErrors[index])}
                            value={priceField.value}
                            onValueChange={priceField.onChange}
                            onBlur={priceField.onBlur}
                          />
                        )}
                      />
                      {priceErrors[index] && (
                        <FieldError id={`unit-price-error-${index}`}>{priceErrors[index]}</FieldError>
                      )}
                    </TableCell>
                  )}
                  <TableCell>
                    {!readOnly && !isSmallest ? (
                      <Tooltip content="Hapus satuan" side="top" className="justify-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="size-9 px-0 md:size-7"
                          aria-label={`Hapus satuan ${label}`}
                          onClick={() => onRemove(index)}
                        >
                          <Trash2 className="size-4 text-ink-muted" aria-hidden="true" />
                        </Button>
                      </Tooltip>
                    ) : null}
                  </TableCell>
                </TableRow>
                <tr className="[&_td]:py-0.5">
                  <TableCell colSpan={columns} className="h-auto">
                    {unitErrors[index] && (
                      <FieldError id={`unit-select-error-${index}`}>{unitErrors[index]}</FieldError>
                    )}
                    {factorErrors[index] && (
                      <FieldError id={`unit-factor-error-${index}`}>{factorErrors[index]}</FieldError>
                    )}
                    {locked ? (
                      <FieldHint>
                        Satuan terkecil terkunci karena produk sudah memiliki pergerakan stok.
                      </FieldHint>
                    ) : isSmallest ? (
                      <FieldHint>
                        Satuan terkecil: menyimpan stok dan harga pokok.
                      </FieldHint>
                    ) : unitName && factor !== undefined && Number.isFinite(factor) && factor > 1 ? (
                      <FieldHint>
                        1 {unitName} = {factor} {smallestName}
                      </FieldHint>
                    ) : null}
                  </TableCell>
                </tr>
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
      {listError && <FieldError>{listError}</FieldError>}
      <FieldHint className="sm:hidden">Geser tabel ke samping untuk melihat semua kolom.</FieldHint>
      {showMargin && (
        <FieldHint>
          {referenceCents === 0n
            ? "Isi harga pokok acuan lebih dulu untuk memakai margin dan markup."
            : "Ubah harga jual, % margin, atau % markup: dua lainnya mengikuti. Hanya harga jual yang disimpan."}
        </FieldHint>
      )}
      {!readOnly && (
        <Button type="button" variant="secondary" className="mt-4" onClick={onAdd}>
          <Plus className="size-4" aria-hidden="true" />
          Tambah satuan
        </Button>
      )}
      {emptyMasterHint}
    </>
  );
}
