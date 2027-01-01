import { Trash2 } from "lucide-react";
import { Controller, type Control, type FieldErrors, type UseFormRegister } from "react-hook-form";

import type { GoodsReceiptPreview } from "@/shared/api/types";
import { formatDecimalString, formatMoney, EMPTY_PLACEHOLDER } from "@/shared/format";
import { Button } from "@/shared/ui/Button";
import { FieldError, FieldHint } from "@/shared/ui/FieldMessage";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";
import { MoneyInput } from "@/shared/ui/MoneyInput";
import { PercentInput } from "@/shared/ui/PercentInput";
import { QuantityInput } from "@/shared/ui/QuantityInput";
import { Select } from "@/shared/ui/Select";

import { baseQuantity, isPositive, unitCost } from "../receiptMath";
import {
  todayInJakarta,
  type GoodsReceiptFormLine,
  type GoodsReceiptFormValues,
} from "../schemas/goodsReceiptFormSchema";
import { DiscountTypeToggle } from "./DiscountTypeToggle";

/**
 * The columns shared by the heading and the rows, in the order of a supplier's
 * invoice. Rows need a container of 48rem (they scroll sideways below the full
 * width); narrower, each line is a box.
 */
export const LINE_COLUMNS =
  "@3xl:grid @3xl:min-w-[67rem] @3xl:grid-cols-[1.5rem_minmax(8rem,1fr)_8rem_5.5rem_3.25rem_5.25rem_9.5rem_6rem_2.75rem_6rem_7.5rem] @3xl:gap-1.5";

/** The headings in column order; `end` marks a number column. */
export const LINE_HEADINGS: { text: string; note?: string; end?: boolean }[] = [
  { text: "No." },
  { text: "Produk" },
  { text: "Kedaluwarsa" },
  { text: "No. batch" },
  { text: "Jumlah", end: true },
  { text: "Satuan" },
  { text: "Harga beli", end: true },
  { text: "Diskon", end: true },
  { text: "Pajak", end: true },
  { text: "Harga pokok", end: true },
  { text: "Sub total", note: "termasuk PPN", end: true },
];

/** One received lot, laid out like a line of the supplier's invoice. */
export function ReceiptLineRow({
  index,
  id,
  line,
  priced,
  taxFree,
  errors,
  control,
  register,
  onRemove,
}: {
  index: number;
  id: string;
  line: GoodsReceiptFormLine;
  /** The server's amounts of this line, once every line is complete. */
  priced: GoodsReceiptPreview["lines"][number] | undefined;
  /** The receipt is entered without PPN at all. */
  taxFree: boolean;
  errors: FieldErrors<GoodsReceiptFormLine> | undefined;
  control: Control<GoodsReceiptFormValues>;
  register: UseFormRegister<GoodsReceiptFormValues>;
  onRemove: () => void;
}) {
  const unit = line.units.find((option) => option.unitId === line.unitId);
  const smallest = line.units.find((option) => option.conversionFactor === 1);
  const label = "@3xl:sr-only";
  const cost =
    priced && unit && isPositive(line.quantity)
      ? unitCost(priced.costAmount, baseQuantity(line.quantity, unit.conversionFactor))
      : "";
  const tax =
    taxFree || !line.taxed ? "Tanpa PPN" : priced ? `${formatDecimalString(priced.taxRatePercent)}%` : "PPN";

  /** A figure of the row that is not typed; its name shows only in the box layout. */
  const figure = (name: string, value: string, note?: string, strong = false) => (
    <div className="text-right tabular-nums @3xl:pt-1.5">
      <span className="block text-xs text-ink-muted @3xl:sr-only">{name}</span>
      <span className={`block text-sm text-ink ${strong ? "font-semibold" : ""}`}>{value}</span>
      {note && <span className="block text-xs text-ink-muted">{note}</span>}
    </div>
  );

  return (
    <div
      role="group"
      aria-labelledby={`${id}-name`}
      data-line={index}
      className={`grid grid-cols-2 gap-3 rounded-lg border border-line p-3 @3xl:items-start @3xl:rounded-none @3xl:border-0 @3xl:border-b @3xl:px-3 @3xl:py-2 ${LINE_COLUMNS}`}
    >
      <span className="hidden pt-1.5 text-right text-sm text-ink-muted tabular-nums @3xl:block">{index + 1}</span>
      <div className="col-span-2 flex items-start justify-between gap-1 @3xl:col-span-1">
        <div id={`${id}-name`}>
          <span className="block text-sm font-semibold text-ink">
            <span className="@3xl:hidden">{index + 1}. </span>
            {line.productName}
          </span>
          <span className="block text-xs text-ink-muted">{line.productCode}</span>
        </div>
        <Button variant="ghost" size="sm" aria-label={`Hapus ${line.productName}`} onClick={onRemove}>
          <Trash2 className="size-4" aria-hidden="true" />
        </Button>
      </div>

      {line.tracksBatch ? (
        <>
          <div>
            <Label htmlFor={`${id}-expiry`} required className={label}>
              Tanggal kedaluwarsa
            </Label>
            <Input
              id={`${id}-expiry`}
              type="date"
              min={todayInJakarta()}
              invalid={Boolean(errors?.expiryDate)}
              {...register(`lines.${index}.expiryDate`)}
            />
            {errors?.expiryDate && <FieldError>{errors.expiryDate.message}</FieldError>}
          </div>
          <div>
            <Label htmlFor={`${id}-batch`} required className={label}>
              Nomor batch
            </Label>
            <Input
              id={`${id}-batch`}
              autoComplete="off"
              maxLength={50}
              invalid={Boolean(errors?.batchNumber)}
              {...register(`lines.${index}.batchNumber`)}
            />
            {errors?.batchNumber && <FieldError>{errors.batchNumber.message}</FieldError>}
          </div>
        </>
      ) : (
        <>
          <span className="hidden pt-1.5 text-ink-muted @3xl:block">{EMPTY_PLACEHOLDER}</span>
          <span className="hidden pt-1.5 text-ink-muted @3xl:block">{EMPTY_PLACEHOLDER}</span>
        </>
      )}

      <div>
        <Label htmlFor={`${id}-quantity`} required className={label}>
          Jumlah
        </Label>
        <Controller
          control={control}
          name={`lines.${index}.quantity`}
          render={({ field }) => (
            <QuantityInput
              id={`${id}-quantity`}
              allowEmpty
              invalid={Boolean(errors?.quantity)}
              value={field.value}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
            />
          )}
        />
        {errors?.quantity && <FieldError>{errors.quantity.message}</FieldError>}
      </div>

      <div>
        <Label htmlFor={`${id}-unit`} required className={label}>
          Satuan
        </Label>
        <Controller
          control={control}
          name={`lines.${index}.unitId`}
          render={({ field }) => (
            <Select
              id={`${id}-unit`}
              aria-invalid={Boolean(errors?.unitId) || undefined}
              ref={field.ref}
              value={field.value}
              onChange={(event) => field.onChange(event.target.value)}
              onBlur={field.onBlur}
            >
              <option value="">Pilih</option>
              {line.units.map((option) => (
                <option key={option.unitId} value={option.unitId}>
                  {option.unitName}
                </option>
              ))}
            </Select>
          )}
        />
        {errors?.unitId && <FieldError>{errors.unitId.message}</FieldError>}
        {unit && unit.conversionFactor > 1 && (
          <FieldHint>
            {isPositive(line.quantity)
              ? `${formatDecimalString(baseQuantity(line.quantity, unit.conversionFactor))} ${smallest?.unitName ?? ""}`
              : `Isi ${formatDecimalString(String(unit.conversionFactor))}`}
          </FieldHint>
        )}
      </div>

      <div>
        <Label htmlFor={`${id}-price`} required className={label}>
          Harga satuan
        </Label>
        <Controller
          control={control}
          name={`lines.${index}.unitPrice`}
          render={({ field }) => (
            <MoneyInput
              id={`${id}-price`}
              allowEmpty
              invalid={Boolean(errors?.unitPrice)}
              value={field.value}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
            />
          )}
        />
        {errors?.unitPrice && <FieldError>{errors.unitPrice.message}</FieldError>}
      </div>

      <div>
        <Label htmlFor={`${id}-discount`} className={label}>
          Diskon
        </Label>
        <Controller
          control={control}
          name={`lines.${index}.discountValue`}
          render={({ field }) => {
            const Field = line.discountType === "percent" ? PercentInput : MoneyInput;
            return (
              <Field
                // A new field per type, so the other type's text is not kept.
                key={line.discountType}
                id={`${id}-discount`}
                allowEmpty
                invalid={Boolean(errors?.discountValue)}
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
              />
            );
          }}
        />
        <Controller
          control={control}
          name={`lines.${index}.discountType`}
          render={({ field }) => (
            <DiscountTypeToggle label="Jenis diskon" value={field.value} onChange={field.onChange} />
          )}
        />
        {errors?.discountValue && <FieldError>{errors.discountValue.message}</FieldError>}
      </div>

      {figure("Pajak", tax)}
      {figure("Harga pokok", cost ? formatMoney(cost) : EMPTY_PLACEHOLDER, cost ? `/${smallest?.unitName ?? ""}` : undefined)}
      {figure("Sub total", priced ? formatMoney(priced.totalAmount) : EMPTY_PLACEHOLDER, undefined, true)}
    </div>
  );
}
