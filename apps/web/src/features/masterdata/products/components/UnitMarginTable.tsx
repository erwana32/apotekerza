import { useState } from "react";
import { Controller, type Control } from "react-hook-form";

import { formatMoney } from "@/shared/format";
import { Input } from "@/shared/ui/Input";
import { MoneyInput } from "@/shared/ui/MoneyInput";
import { Tooltip } from "@/shared/ui/Tooltip";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/shared/ui/Table";
import { FieldError, FieldHint } from "@/shared/ui/FieldMessage";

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

type RowProps = {
  index: number;
  name: string;
  label: string;
  price: string;
  costCents: bigint;
  readOnly: boolean;
  control: Control<ProductFormValues>;
  /** The selling-price error of this row, shown under the price. */
  error?: string;
  onPriceChange: (index: number, value: string) => void;
};

function UnitMarginRow({
  index,
  name,
  label,
  price,
  costCents,
  readOnly,
  control,
  error,
  onPriceChange,
}: RowProps) {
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
    <TableRow>
      <TableCell className="font-medium">{name}</TableCell>
      <TableCell className="text-right tabular-nums">{formatMoney(centsToDecimal(costCents))}</TableCell>
      <TableCell className="min-w-44">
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
      <TableCell className="text-right tabular-nums">
        {priceCents === 0n ? "-" : formatMoney(centsToDecimal(priceCents - costCents))}
      </TableCell>
      <TableCell className="min-w-28">
        <PercentField
          label={`% Margin ${label}`}
          value={marginText}
          disabled={readOnly || noCost}
          onChange={(text) => typed("margin", text)}
          onBlur={() => setEdit(null)}
        />
      </TableCell>
      <TableCell className="min-w-28">
        <PercentField
          label={`% Markup ${label}`}
          value={markupText}
          disabled={readOnly || noCost}
          onChange={(text) => typed("markup", text)}
          onBlur={() => setEdit(null)}
        />
      </TableCell>
    </TableRow>
  );
}

export type UnitMarginTableProps = {
  units: ProductFormValues["units"];
  /** The name of each unit row, by index, read from the unit master ("" while no unit is chosen). */
  unitNames: string[];
  /** The reference cost per smallest unit, a decimal string. */
  referenceCost: string;
  readOnly: boolean;
  control: Control<ProductFormValues>;
  /** The selling-price error of each unit row, by index. */
  priceErrors: (string | undefined)[];
  onPriceChange: (index: number, value: string) => void;
};

/**
 * UnitMarginTable is the price calculator of the Harga tab, after the
 * reference system's "Lihat Margin": for each unit, the cost (reference cost
 * times the conversion factor), the selling price, the profit, and the margin
 * and markup percent. Change the selling price, the margin, or the markup and
 * the other two follow. Margin is profit over the selling price; markup is
 * profit over the cost. All arithmetic is BigInt cents. Only the selling price
 * is saved: margin and markup help set it and are never sent to the API.
 */
export function UnitMarginTable({
  units,
  unitNames,
  referenceCost,
  readOnly,
  control,
  priceErrors,
  onPriceChange,
}: UnitMarginTableProps) {
  const referenceCents = MONEY_PATTERN.test(referenceCost) ? toCents(referenceCost) : 0n;
  return (
    <>
      <Table>
        <TableHead>
          <TableRow>
            <TableHeaderCell>Satuan</TableHeaderCell>
            <TableHeaderCell className="text-right">Harga pokok</TableHeaderCell>
            <TableHeaderCell>Harga jual</TableHeaderCell>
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
          </TableRow>
        </TableHead>
        <TableBody>
          {units.map((unit, index) => (
            <UnitMarginRow
              key={index}
              index={index}
              name={unitNames[index] || `Satuan ${index + 1}`}
              label={index === 0 ? "terkecil" : `tingkat ${index + 1}`}
              price={unit.sellingPriceAmount}
              costCents={referenceCents * wholeFactor(unit.conversionFactor)}
              readOnly={readOnly}
              control={control}
              error={priceErrors[index]}
              onPriceChange={onPriceChange}
            />
          ))}
        </TableBody>
      </Table>
      <FieldHint>
        {referenceCents === 0n
          ? "Isi harga pokok acuan lebih dulu untuk memakai margin dan markup."
          : "Ubah harga jual, % margin, atau % markup: dua lainnya mengikuti. Hanya harga jual yang disimpan."}
      </FieldHint>
    </>
  );
}
