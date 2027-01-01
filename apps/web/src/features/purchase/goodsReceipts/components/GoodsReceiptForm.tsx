import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState, type KeyboardEvent } from "react";
import { Controller, useFieldArray, useForm, useWatch, type Path } from "react-hook-form";

import type { GoodsReceiptPreview, Product } from "@/shared/api/types";
import { isApiError } from "@/shared/apiClient";
import { FormToolbar } from "@/shared/components/FormToolbar";
import { messageForError } from "@/shared/errorMessages";
import { EMPTY_PLACEHOLDER, formatMoney } from "@/shared/format";
import { ListError } from "@/shared/list/ListError";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";
import { Dialog } from "@/shared/ui/Dialog";
import { FieldError, FieldHint } from "@/shared/ui/FieldMessage";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";
import { MoneyInput } from "@/shared/ui/MoneyInput";
import { Select } from "@/shared/ui/Select";
import { useDebouncedValue } from "@/shared/useDebouncedValue";
import { useUnsavedChangesWarning } from "@/shared/useUnsavedChangesWarning";

import { usePreviewNow, useReceiptPreview } from "../hooks/useGoodsReceipts";
import { useSuppliers } from "../hooks/useSuppliers";
import {
  defaultGoodsReceiptFormValues,
  goodsReceiptFormSchema,
  lineForProduct,
  MAX_LINES,
  toPreviewRequest,
  type GoodsReceiptFormValues,
} from "../schemas/goodsReceiptFormSchema";
import { ProductSearchField } from "./ProductSearchField";
import { LINE_COLUMNS, LINE_HEADINGS, ReceiptLineRow } from "./ReceiptLineRow";

/** The fields of a line that can show a server error under them. */
const LINE_FIELDS = new Set(["unitId", "quantity", "unitPrice", "discountValue", "batchNumber", "expiryDate"]);

export type GoodsReceiptFormProps = {
  cancelTo: string;
  onSubmit: (values: GoodsReceiptFormValues) => Promise<void>;
};

/** The server's reason in the user's words, for the fields pricing rejects. */
function pricingMessage(failure: unknown): string {
  const field = isApiError(failure) ? String(failure.details.field ?? "") : "";
  if (field === "taxAmount") {
    return "PPN di faktur hanya boleh beda paling banyak Rp 100 dari hitungan.";
  }
  if (field.endsWith(".discountValue")) {
    return `Barang ${Number(/\d+/.exec(field)?.[0] ?? 0) + 1}: diskon melebihi harga barisnya.`;
  }
  return messageForError(failure);
}

/** Enter goes to the next field instead of saving, as on a paper invoice. */
function nextFieldOnEnter(event: KeyboardEvent<HTMLDivElement>) {
  const target = event.target as HTMLElement;
  if (event.key !== "Enter" || !target.matches("input, select")) {
    return;
  }
  event.preventDefault();
  const fields = [...event.currentTarget.querySelectorAll<HTMLElement>("input, select")];
  fields[fields.indexOf(target) + 1]?.focus();
}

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
  /** The validated values and their amounts, waiting for the confirmation. */
  const [confirming, setConfirming] = useState<{
    values: GoodsReceiptFormValues;
    amounts: GoodsReceiptPreview;
  } | null>(null);
  const [added, setAdded] = useState<number | null>(null);
  const previewNow = usePreviewNow();

  const taxMode = useWatch({ control, name: "taxMode" });
  const taxAmount = useWatch({ control, name: "taxAmount" });
  const typed = toPreviewRequest({ taxMode, taxAmount, lines: lines ?? [] });
  const request = typed ? JSON.stringify(typed) : "";
  const debounced = useDebouncedValue(request);
  const preview = useReceiptPreview(debounced);
  // Amounts of an older text are not shown as the amounts of this one.
  const amounts = request !== "" && request === debounced ? preview.data : undefined;

  // The first field of a new line, once it is on screen.
  useEffect(() => {
    if (added !== null) {
      document.querySelector<HTMLElement>(`[data-line="${added}"] input`)?.focus();
      setAdded(null);
    }
  }, [added]);
  const [saving, setSaving] = useState(false);

  // Saving leaves through the router, which this does not block.
  useUnsavedChangesWarning(isDirty);

  const review = handleSubmit(async (values) => {
    const body = toPreviewRequest(values);
    if (!body) {
      return;
    }
    try {
      setConfirming({ values, amounts: await previewNow.mutateAsync(body) });
    } catch (failure) {
      setError("root", { message: pricingMessage(failure) });
    }
  });

  const save = async () => {
    if (!confirming) {
      return;
    }
    setSaving(true);
    try {
      await onSubmit(confirming.values);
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
    append(lineForProduct(product), { shouldFocus: false });
    setAdded(fields.length);
  };

  const supplierName = suppliers.find((item) => item.id === confirming?.values.supplierId)?.name;
  const linesError = errors.lines?.root?.message ?? errors.lines?.message;

  return (
    <>
      <form onSubmit={review} noValidate>
        <FormToolbar dirty={isDirty} pending={saving || previewNow.isPending} cancelTo={cancelTo} />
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
              <div>
                <Label htmlFor="goods-receipt-tax-mode">Harga di faktur</Label>
                <Select id="goods-receipt-tax-mode" className="mt-1" {...register("taxMode")}>
                  <option value="excluded">Belum termasuk PPN</option>
                  <option value="included">Sudah termasuk PPN</option>
                  <option value="none">Tanpa PPN</option>
                </Select>
                <FieldHint>PPN dihitung hanya untuk produk yang punya aturan pajak.</FieldHint>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Barang diterima</CardTitle>
            </CardHeader>
            <CardContent className="@container space-y-3">
              {fields.length > 0 && (
                <div className="overflow-x-auto" onKeyDown={nextFieldOnEnter}>
                  <div
                    aria-hidden="true"
                    className={`hidden border-b border-line pb-1 text-[0.6875rem] font-semibold tracking-wide text-ink-muted ${LINE_COLUMNS}`}
                  >
                    {LINE_HEADINGS.map((heading) => (
                      <span key={heading}>{heading}</span>
                    ))}
                  </div>
                  <div className="space-y-3 @3xl:space-y-0">
                    {fields.map((item, index) => (
                      <ReceiptLineRow
                        key={item.id}
                        id={`goods-receipt-line-${item.id}`}
                        index={index}
                        line={lines?.[index] ?? item}
                        priced={amounts?.lines[index]}
                        errors={errors.lines?.[index]}
                        control={control}
                        register={register}
                        onRemove={() => remove(index)}
                      />
                    ))}
                  </div>
                </div>
              )}

              {linesError && <FieldError>{linesError}</FieldError>}
              <ProductSearchField onPick={add} disabled={fields.length >= MAX_LINES} />

              <div className="ml-auto w-full max-w-xs space-y-2 text-sm tabular-nums">
                {preview.isError && request === debounced && <Alert>{pricingMessage(preview.error)}</Alert>}
                <dl className="space-y-1">
                  {(
                    [
                      ["Subtotal", amounts?.subtotalAmount],
                      ["PPN", amounts?.taxAmount],
                      ["Total", amounts?.totalAmount],
                    ] as const
                  ).map(([name, value]) => (
                    <div key={name} className="flex justify-between gap-3 last:font-semibold">
                      <dt>{name}</dt>
                      <dd>{value ? formatMoney(value) : EMPTY_PLACEHOLDER}</dd>
                    </div>
                  ))}
                </dl>
                {amounts && amounts.discountAmount !== "0.00" && (
                  <p className="text-xs text-ink-muted">Sudah dipotong diskon {formatMoney(amounts.discountAmount)}.</p>
                )}
                {taxMode !== "none" && (
                  <div>
                    <Label htmlFor="goods-receipt-tax-amount">PPN di faktur</Label>
                    <Controller
                      control={control}
                      name="taxAmount"
                      render={({ field }) => (
                        <MoneyInput
                          id="goods-receipt-tax-amount"
                          className="mt-1"
                          allowEmpty
                          value={field.value}
                          onValueChange={field.onChange}
                          onBlur={field.onBlur}
                        />
                      )}
                    />
                    <FieldHint>Isi hanya jika beda pembulatan dengan hitungan.</FieldHint>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </form>

      <Dialog
        open={confirming !== null}
        title="Simpan penerimaan barang?"
        busy={saving}
        onClose={() => setConfirming(null)}
      >
        {confirming && (
          <p className="text-sm text-ink">
            {confirming.values.lines.length} barang dari {supplierName}, total{" "}
            {formatMoney(confirming.amounts.totalAmount)}. Stok dan jurnal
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
