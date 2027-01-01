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

import { baseQuantity, isPositive } from "../receiptMath";
import {
  todayInJakarta,
  type GoodsReceiptFormLine,
  type GoodsReceiptFormValues,
} from "../schemas/goodsReceiptFormSchema";

/**
 * The columns shared by the heading and the rows. Rows need a container of 48rem
 * (they scroll sideways below the full width); narrower, each line is a box.
 */
export const LINE_COLUMNS =
  "@3xl:grid @3xl:min-w-[58.25rem] @3xl:grid-cols-[minmax(7rem,1fr)_6rem_8.25rem_4rem_5.5rem_8rem_7rem_7.5rem_2rem] @3xl:gap-1.5";

export const LINE_HEADINGS = [
  "Produk",
  "Nomor batch",
  "Kedaluwarsa",
  "Jumlah",
  "Satuan",
  "Harga/satuan",
  "Diskon",
  "Total harga",
];

/** One received lot, laid out like a line of the supplier's invoice. */
export function ReceiptLineRow({
  index,
  id,
  line,
  priced,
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
  errors: FieldErrors<GoodsReceiptFormLine> | undefined;
  control: Control<GoodsReceiptFormValues>;
  register: UseFormRegister<GoodsReceiptFormValues>;
  onRemove: () => void;
}) {
  const unit = line.units.find((option) => option.unitId === line.unitId);
  const smallest = line.units.find((option) => option.conversionFactor === 1);
  const label = "@3xl:sr-only";

  return (
    <div
      role="group"
      aria-labelledby={`${id}-name`}
      data-line={index}
      className={`grid grid-cols-2 gap-3 rounded-lg border border-line p-3 @3xl:items-start @3xl:rounded-none @3xl:border-0 @3xl:border-b @3xl:px-0 @3xl:py-2 ${LINE_COLUMNS}`}
    >
      <div id={`${id}-name`} className="col-span-2 @3xl:col-span-1">
        <span className="block text-sm font-semibold text-ink">
          {index + 1}. {line.productName}
        </span>
        <span className="block text-xs text-ink-muted">{line.productCode}</span>
      </div>

      {line.tracksBatch ? (
        <>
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
        </>
      ) : (
        <>
          <span className="hidden text-ink-muted @3xl:block">{EMPTY_PLACEHOLDER}</span>
          <span className="hidden text-ink-muted @3xl:block">{EMPTY_PLACEHOLDER}</span>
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
        <div className="flex gap-1 @3xl:flex-col">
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
                  className="min-w-0 flex-1 @3xl:flex-none"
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
              <Select
                aria-label="Jenis diskon"
                className="w-18 shrink-0 @3xl:w-full"
                value={field.value}
                onChange={(event) => field.onChange(event.target.value)}
              >
                <option value="percent">%</option>
                <option value="amount">Rp</option>
              </Select>
            )}
          />
        </div>
        {errors?.discountValue && <FieldError>{errors.discountValue.message}</FieldError>}
      </div>

      <div className="text-right tabular-nums">
        <span className="block text-xs text-ink-muted @3xl:sr-only">Total harga</span>
        <span className="block text-sm font-semibold text-ink">
          {priced ? formatMoney(priced.totalAmount) : EMPTY_PLACEHOLDER}
        </span>
        {priced && priced.taxAmount !== "0.00" && (
          <span className="block text-xs text-ink-muted">PPN {formatMoney(priced.taxAmount)}</span>
        )}
      </div>

      <Button
        variant="ghost"
        size="sm"
        className="col-span-2 justify-self-end @3xl:col-span-1"
        aria-label={`Hapus ${line.productName}`}
        onClick={onRemove}
      >
        <Trash2 className="size-4" aria-hidden="true" />
        <span className="@3xl:hidden">Hapus</span>
      </Button>
    </div>
  );
}
