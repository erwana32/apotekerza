import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Controller, useFieldArray, useForm, useWatch, type Path } from "react-hook-form";

import type { Product } from "@/shared/api/types";
import { isApiError } from "@/shared/apiClient";
import { FormToolbar } from "@/shared/components/FormToolbar";
import { messageForError } from "@/shared/errorMessages";
import { formatDecimalString, formatMoney } from "@/shared/format";
import { ListError } from "@/shared/list/ListError";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";
import { Dialog } from "@/shared/ui/Dialog";
import { FieldError, FieldHint } from "@/shared/ui/FieldMessage";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";
import { MoneyInput } from "@/shared/ui/MoneyInput";
import { QuantityInput } from "@/shared/ui/QuantityInput";
import { Select } from "@/shared/ui/Select";
import { useUnsavedChangesWarning } from "@/shared/useUnsavedChangesWarning";

import { useSuppliers } from "../hooks/useSuppliers";
import { baseQuantity, isPositive, sumMoney, unitPrice } from "../receiptMath";
import {
  defaultGoodsReceiptFormValues,
  goodsReceiptFormSchema,
  lineForProduct,
  MAX_LINES,
  todayInJakarta,
  type GoodsReceiptFormLine,
  type GoodsReceiptFormValues,
} from "../schemas/goodsReceiptFormSchema";
import { ProductPickerDialog } from "./ProductPickerDialog";

/** The fields of a line that can show a server error under them. */
const LINE_FIELDS = new Set(["unitId", "quantity", "totalAmount", "batchNumber", "expiryDate"]);

export type GoodsReceiptFormProps = {
  cancelTo: string;
  onSubmit: (values: GoodsReceiptFormValues) => Promise<void>;
};

/**
 * GoodsReceiptForm is the form of a new goods receipt. Saving posts it at once
 * and it cannot be cancelled yet, so it asks for confirmation first.
 */
export function GoodsReceiptForm({ cancelTo, onSubmit }: GoodsReceiptFormProps) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isDirty },
  } = useForm<GoodsReceiptFormValues>({
    resolver: zodResolver(goodsReceiptFormSchema),
    defaultValues: defaultGoodsReceiptFormValues,
  });
  const { fields, append, remove } = useFieldArray({ control, name: "lines" });
  const lines = useWatch({ control, name: "lines" });
  const { suppliers, isError, error, refetch } = useSuppliers(true);
  const [picking, setPicking] = useState(false);
  /** The validated values waiting for the confirmation. */
  const [confirming, setConfirming] = useState<GoodsReceiptFormValues | null>(null);
  const [saving, setSaving] = useState(false);

  // Saving leaves through the router, which this does not block.
  useUnsavedChangesWarning(isDirty);

  const review = handleSubmit((values) => setConfirming(values));

  const save = async () => {
    if (!confirming) {
      return;
    }
    setSaving(true);
    try {
      await onSubmit(confirming);
    } catch (failure) {
      setConfirming(null);
      const field = isApiError(failure) ? failure.details.field : undefined;
      const match = typeof field === "string" ? /^lines\[(\d+)\]\.(\w+)$/.exec(field) : null;
      const path: Path<GoodsReceiptFormValues> | "root" =
        match && LINE_FIELDS.has(match[2])
          ? (`lines.${match[1]}.${match[2]}` as Path<GoodsReceiptFormValues>)
          : "root";
      const line = match ? `Barang ${Number(match[1]) + 1}: ` : "";
      setError(path, { message: `${path === "root" ? line : ""}${messageForError(failure)}` });
    } finally {
      setSaving(false);
    }
  };

  const add = (product: Product) => {
    append(lineForProduct(product));
    setPicking(false);
  };

  const total = sumMoney((lines ?? []).map((line) => line.totalAmount));
  const supplierName = suppliers.find((item) => item.id === confirming?.supplierId)?.name;
  const linesError = errors.lines?.root?.message ?? errors.lines?.message;

  return (
    <>
      <form onSubmit={review} noValidate>
        <FormToolbar dirty={isDirty} pending={saving} cancelTo={cancelTo} />
        {errors.root?.message && <Alert className="mb-4">{errors.root.message}</Alert>}
        <p className="mb-3 text-xs text-ink-muted">Yang bertanda * wajib diisi.</p>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Data penerimaan</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="goods-receipt-supplier" required>
                  Pemasok
                </Label>
                <Controller
                  control={control}
                  name="supplierId"
                  render={({ field }) => (
                    <Select
                      id="goods-receipt-supplier"
                      className="mt-1"
                      aria-invalid={Boolean(errors.supplierId) || undefined}
                      aria-describedby={errors.supplierId ? "goods-receipt-supplier-error" : undefined}
                      ref={field.ref}
                      value={field.value}
                      onChange={(event) => field.onChange(event.target.value)}
                      onBlur={field.onBlur}
                    >
                      <option value="">Pilih pemasok</option>
                      {suppliers.map((supplier) => (
                        <option key={supplier.id} value={supplier.id}>
                          {supplier.name}
                        </option>
                      ))}
                    </Select>
                  )}
                />
                {errors.supplierId && (
                  <FieldError id="goods-receipt-supplier-error">{errors.supplierId.message}</FieldError>
                )}
                {isError && <ListError error={error} onRetry={() => void refetch()} />}
              </div>
              <div>
                <Label htmlFor="goods-receipt-reference">No. surat jalan/faktur</Label>
                <Input
                  id="goods-receipt-reference"
                  className="mt-1"
                  autoComplete="off"
                  maxLength={50}
                  invalid={Boolean(errors.supplierReference)}
                  {...register("supplierReference")}
                />
                {errors.supplierReference && <FieldError>{errors.supplierReference.message}</FieldError>}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Barang diterima</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {fields.map((item, index) => {
                const line: GoodsReceiptFormLine = lines?.[index] ?? item;
                const lineErrors = errors.lines?.[index];
                const id = `goods-receipt-line-${item.id}`;
                const unit = line.units.find((option) => option.unitId === line.unitId);
                const smallest = line.units.find((option) => option.conversionFactor === 1);
                const preview =
                  unit && isPositive(line.quantity)
                    ? [
                        unit.conversionFactor > 1 &&
                          `${formatDecimalString(baseQuantity(line.quantity, unit.conversionFactor))} ${smallest?.unitName ?? ""}`,
                        line.totalAmount !== "" &&
                          `${formatMoney(unitPrice(line.totalAmount, line.quantity))} per ${unit.unitName}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    : "";
                return (
                  <div key={item.id} role="group" aria-labelledby={`${id}-name`} className="rounded-lg border border-line p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div id={`${id}-name`}>
                        <span className="block text-sm font-semibold text-ink">
                          {index + 1}. {line.productName}
                        </span>
                        <span className="block text-xs text-ink-muted">{line.productCode}</span>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Hapus ${line.productName}`}
                        onClick={() => remove(index)}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                        Hapus
                      </Button>
                    </div>

                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      <div>
                        <Label htmlFor={`${id}-unit`} required>
                          Satuan
                        </Label>
                        <Controller
                          control={control}
                          name={`lines.${index}.unitId`}
                          render={({ field }) => (
                            <Select
                              id={`${id}-unit`}
                              className="mt-1"
                              aria-invalid={Boolean(lineErrors?.unitId) || undefined}
                              ref={field.ref}
                              value={field.value}
                              onChange={(event) => field.onChange(event.target.value)}
                              onBlur={field.onBlur}
                            >
                              <option value="">Pilih satuan</option>
                              {line.units.map((option) => (
                                <option key={option.unitId} value={option.unitId}>
                                  {option.conversionFactor > 1
                                    ? `${option.unitName} (isi ${formatDecimalString(String(option.conversionFactor))})`
                                    : option.unitName}
                                </option>
                              ))}
                            </Select>
                          )}
                        />
                        {lineErrors?.unitId && <FieldError>{lineErrors.unitId.message}</FieldError>}
                      </div>
                      <div>
                        <Label htmlFor={`${id}-quantity`} required>
                          Jumlah
                        </Label>
                        <Controller
                          control={control}
                          name={`lines.${index}.quantity`}
                          render={({ field }) => (
                            <QuantityInput
                              id={`${id}-quantity`}
                              className="mt-1"
                              allowEmpty
                              invalid={Boolean(lineErrors?.quantity)}
                              value={field.value}
                              onValueChange={field.onChange}
                              onBlur={field.onBlur}
                            />
                          )}
                        />
                        {lineErrors?.quantity && <FieldError>{lineErrors.quantity.message}</FieldError>}
                      </div>
                      <div>
                        <Label htmlFor={`${id}-total`} required>
                          Total harga
                        </Label>
                        <Controller
                          control={control}
                          name={`lines.${index}.totalAmount`}
                          render={({ field }) => (
                            <MoneyInput
                              id={`${id}-total`}
                              className="mt-1"
                              allowEmpty
                              invalid={Boolean(lineErrors?.totalAmount)}
                              value={field.value}
                              onValueChange={field.onChange}
                              onBlur={field.onBlur}
                            />
                          )}
                        />
                        {lineErrors?.totalAmount && <FieldError>{lineErrors.totalAmount.message}</FieldError>}
                      </div>
                    </div>
                    {preview && <FieldHint>{preview}</FieldHint>}

                    {line.tracksBatch && (
                      <div className="mt-3 grid gap-3 sm:grid-cols-3">
                        <div>
                          <Label htmlFor={`${id}-batch`} required>
                            Nomor batch
                          </Label>
                          <Input
                            id={`${id}-batch`}
                            className="mt-1"
                            autoComplete="off"
                            maxLength={50}
                            invalid={Boolean(lineErrors?.batchNumber)}
                            {...register(`lines.${index}.batchNumber`)}
                          />
                          {lineErrors?.batchNumber && <FieldError>{lineErrors.batchNumber.message}</FieldError>}
                        </div>
                        <div>
                          <Label htmlFor={`${id}-expiry`} required>
                            Tanggal kedaluwarsa
                          </Label>
                          <Input
                            id={`${id}-expiry`}
                            className="mt-1"
                            type="date"
                            min={todayInJakarta()}
                            invalid={Boolean(lineErrors?.expiryDate)}
                            {...register(`lines.${index}.expiryDate`)}
                          />
                          {lineErrors?.expiryDate && <FieldError>{lineErrors.expiryDate.message}</FieldError>}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {linesError && <FieldError>{linesError}</FieldError>}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button variant="secondary" onClick={() => setPicking(true)} disabled={fields.length >= MAX_LINES}>
                  <Plus className="size-4" aria-hidden="true" />
                  Tambah produk
                </Button>
                <p className="text-sm font-semibold text-ink tabular-nums">Total: {formatMoney(total)}</p>
              </div>
              <FieldHint>Total harga adalah jumlah yang harus dibayar untuk baris itu, termasuk PPN.</FieldHint>
            </CardContent>
          </Card>
        </div>
      </form>

      <ProductPickerDialog open={picking} onClose={() => setPicking(false)} onPick={add} />

      <Dialog
        open={confirming !== null}
        title="Simpan penerimaan barang?"
        busy={saving}
        onClose={() => setConfirming(null)}
      >
        {confirming && (
          <p className="text-sm text-ink">
            {confirming.lines.length} barang dari {supplierName}, total{" "}
            {formatMoney(sumMoney(confirming.lines.map((line) => line.totalAmount)))}. Stok dan jurnal
            langsung tercatat, dan penerimaan belum bisa dibatalkan.
          </p>
        )}
        <div className="mt-5 flex justify-end gap-3">
          <Button variant="secondary" disabled={saving} onClick={() => setConfirming(null)}>
            Periksa lagi
          </Button>
          <Button loading={saving} onClick={() => void save()}>
            Ya, simpan
          </Button>
        </div>
      </Dialog>
    </>
  );
}
