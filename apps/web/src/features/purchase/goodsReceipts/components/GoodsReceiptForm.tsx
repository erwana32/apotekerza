import { zodResolver } from "@hookform/resolvers/zod";
import { Fragment, useEffect, useState, type KeyboardEvent } from "react";
import { Controller, useFieldArray, useForm, useWatch, type Path } from "react-hook-form";

import { ProductSearchField } from "@/features/masterdata/products/components/ProductSearchField";
import type { GoodsReceiptPreview, Product } from "@/shared/api/types";
import { isApiError } from "@/shared/apiClient";
import { FormDraftDialog } from "@/shared/components/FormDraftDialog";
import { FormToolbar } from "@/shared/components/FormToolbar";
import { QuickAddButton } from "@/shared/components/QuickAddButton";
import { messageForError } from "@/shared/errorMessages";
import { EMPTY_PLACEHOLDER, formatDate, formatDecimalString, formatMoney } from "@/shared/format";
import { ListError } from "@/shared/list/ListError";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Card } from "@/shared/ui/Card";
import { Dialog } from "@/shared/ui/Dialog";
import { FieldError, FieldHint } from "@/shared/ui/FieldMessage";
import { Input } from "@/shared/ui/Input";
import { IntegerInput } from "@/shared/ui/IntegerInput";
import { PercentInput } from "@/shared/ui/PercentInput";
import { Textarea } from "@/shared/ui/Textarea";
import { Label } from "@/shared/ui/Label";
import { MoneyInput } from "@/shared/ui/MoneyInput";
import { SearchSelect } from "@/shared/ui/SearchSelect";
import { Select } from "@/shared/ui/Select";
import { useDebouncedValue } from "@/shared/useDebouncedValue";
import { useFormDraft } from "@/shared/useFormDraft";
import { useUnsavedChangesWarning } from "@/shared/useUnsavedChangesWarning";

import { usePreviewNow, useReceiptPreview } from "../hooks/useGoodsReceipts";
import { useSuppliers } from "../hooks/useSuppliers";
import {
  defaultGoodsReceiptFormValues,
  dueDate,
  earliestDate,
  resumedReceiptDate,
  todayInJakarta,
  goodsReceiptFormSchema,
  lineForProduct,
  MAX_LINES,
  toPreviewRequest,
  type GoodsReceiptFormValues,
} from "../schemas/goodsReceiptFormSchema";
import { LINE_COLUMNS, LINE_HEADINGS, ReceiptLineRow } from "./ReceiptLineRow";
import { SupplierQuickAdd } from "./SupplierQuickAdd";
import { DiscountTypeToggle } from "./DiscountTypeToggle";
import { WarehouseSelect } from "./WarehouseSelect";

/** The fields of a line that can show a server error under them. */
const LINE_FIELDS = new Set(["unitId", "quantity", "unitPrice", "discountValue", "batchNumber", "expiryDate"]);

export type GoodsReceiptFormProps = {
  cancelTo: string;
  /** Where the unsaved receipt is kept in this browser; without it nothing is kept. */
  draftKey?: string;
  /** Whether the user may add a supplier from here. */
  canAddSupplier: boolean;
  /** Whether the user may read the warehouses; without it the default one is used. */
  canPickWarehouse: boolean;
  /** The idempotency key of this receipt, kept with the draft. */
  requestId: string;
  onResumeRequestId: (requestId: string) => void;
  onSubmit: (values: GoodsReceiptFormValues) => Promise<void>;
};

/** The server's reason in the user's words, for the fields pricing rejects. */
function pricingMessage(failure: unknown): string {
  const field = isApiError(failure) ? String(failure.details.field ?? "") : "";
  if (field === "taxAmount") {
    return "PPN di faktur hanya boleh beda paling banyak Rp 100 dari hitungan.";
  }
  if (field === "discountValue") {
    return "Diskon faktur melebihi harga barangnya.";
  }
  if (field === "otherCostAmount") {
    return "Biaya lainnya butuh minimal satu barang yang berharga.";
  }
  if (field === "cashbackAmount") {
    return "Cashback melebihi jumlah yang harus dibayar.";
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
export function GoodsReceiptForm({
  cancelTo,
  draftKey,
  canAddSupplier,
  canPickWarehouse,
  requestId,
  onResumeRequestId,
  onSubmit,
}: GoodsReceiptFormProps) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    reset,
    setValue,
    formState: { errors, isDirty },
  } = useForm<GoodsReceiptFormValues>({
    resolver: zodResolver(goodsReceiptFormSchema),
    defaultValues: defaultGoodsReceiptFormValues(),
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
  const [addingSupplier, setAddingSupplier] = useState(false);

  const taxMode = useWatch({ control, name: "taxMode" });
  const taxAmount = useWatch({ control, name: "taxAmount" });
  const [discountType, discountValue, otherCostAmount, cashbackAmount] = useWatch({
    control,
    name: ["discountType", "discountValue", "otherCostAmount", "cashbackAmount"],
  });
  const [paymentMethod, invoiceDate, termDays] = useWatch({
    control,
    name: ["paymentMethod", "invoiceDate", "termDays"],
  });
  const typed = toPreviewRequest({
    taxMode,
    taxAmount,
    discountType,
    discountValue,
    otherCostAmount,
    cashbackAmount,
    lines: lines ?? [],
  });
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

  const draft = useFormDraft({ storageKey: draftKey, values: useWatch({ control }), dirty: isDirty, requestId });
  const resumeDraft = () => {
    const found = draft.resume();
    if (found) {
      const values = { ...defaultGoodsReceiptFormValues(), ...found.values };
      reset(
        { ...values, receiptDate: resumedReceiptDate(values.receiptDate, found.savedAt) },
        { keepDefaultValues: true },
      );
      if (found.requestId) {
        onResumeRequestId(found.requestId);
      }
    }
  };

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
      draft.finish();
    } catch (failure) {
      setConfirming(null);
      const field = isApiError(failure) ? failure.details.field : undefined;
      const match = typeof field === "string" ? /^lines\[(\d+)\]\.(\w+)$/.exec(field) : null;
      const path: Path<GoodsReceiptFormValues> | "root" =
        match &&
        LINE_FIELDS.has(match[2]) &&
        // Batch fields are not drawn for a line added before the product was tracked per batch.
        (confirming.values.lines[Number(match[1])]?.tracksBatch || !["batchNumber", "expiryDate"].includes(match[2]))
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
        <FormToolbar dirty={isDirty} pending={saving || previewNow.isPending} cancelTo={cancelTo} onCancel={draft.finish} />
        {errors.root?.message && <Alert className="mb-4">{errors.root.message}</Alert>}

        {/* One panel like a supplier's invoice: the header fields, the lines, the sums. */}
        <Card>
          <div className="grid items-start gap-3 border-b border-line p-3 sm:grid-cols-2 xl:grid-cols-5">
            <div>
                <Label htmlFor="goods-receipt-supplier" required>
                  Pemasok
                </Label>
                <div className="mt-1 flex gap-2">
                <Controller
                  control={control}
                  name="supplierId"
                  render={({ field }) => (
                    <SearchSelect
                      id="goods-receipt-supplier"
                      className="flex-1"
                      placeholder="Pilih pemasok"
                      invalid={Boolean(errors.supplierId)}
                      aria-describedby={errors.supplierId ? "goods-receipt-supplier-error" : undefined}
                      ref={field.ref}
                      options={suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }))}
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                    />
                  )}
                />
                {canAddSupplier && <QuickAddButton noun="pemasok" onClick={() => setAddingSupplier(true)} />}
                </div>
                {errors.supplierId && (
                  <FieldError id="goods-receipt-supplier-error">{errors.supplierId.message}</FieldError>
                )}
                {isError && <ListError error={error} onRetry={() => void refetch()} />}
              </div>
            <div>
              <Label htmlFor="goods-receipt-order">No. Surat Pesanan</Label>
              <Input
                id="goods-receipt-order"
                className="mt-1"
                autoComplete="off"
                maxLength={50}
                {...register("orderReference")}
              />
            </div>
            <div>
              <Label htmlFor="goods-receipt-reference">No. faktur/surat jalan</Label>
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
            {(
              [
                ["invoiceDate", "Tanggal faktur"],
                ["receiptDate", "Tanggal penerimaan"],
              ] as const
            ).map(([name, text]) => (
              <div key={name}>
                <Label htmlFor={`goods-receipt-${name}`} required>
                  {text}
                </Label>
                <Input
                  id={`goods-receipt-${name}`}
                  className="mt-1"
                  type="date"
                  min={earliestDate()}
                  max={todayInJakarta()}
                  invalid={Boolean(errors[name])}
                  {...register(name)}
                />
                {errors[name] && <FieldError>{errors[name].message}</FieldError>}
              </div>
            ))}
            <div>
              <Label htmlFor="goods-receipt-tax-mode">Harga di faktur</Label>
              <Select id="goods-receipt-tax-mode" className="mt-1" {...register("taxMode")}>
                <option value="excluded">Belum termasuk PPN</option>
                <option value="included">Sudah termasuk PPN</option>
                <option value="none">Tanpa PPN</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="goods-receipt-warehouse">Gudang penerima</Label>
              {canPickWarehouse ? (
                // Controlled: a resumed draft keeps its choice while the list is still loading.
                <Controller
                  control={control}
                  name="warehouseId"
                  render={({ field }) => (
                    <WarehouseSelect
                      id="goods-receipt-warehouse"
                      className="mt-1"
                      value={field.value}
                      onChange={(event) => field.onChange(event.target.value)}
                      onBlur={field.onBlur}
                    />
                  )}
                />
              ) : (
                <Input id="goods-receipt-warehouse" className="mt-1" value="Gudang utama" readOnly />
              )}
            </div>
            <div>
              <Label htmlFor="goods-receipt-payment">Jenis pembayaran</Label>
              <Select id="goods-receipt-payment" className="mt-1" {...register("paymentMethod")}>
                <option value="credit">Kredit</option>
                <option value="cash">Tunai</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="goods-receipt-term" required={paymentMethod === "credit"}>
                Tempo pembayaran
              </Label>
              <Controller
                control={control}
                name="termDays"
                render={({ field }) => (
                  <IntegerInput
                    id="goods-receipt-term"
                    className="mt-1"
                    suffix="hari"
                    disabled={paymentMethod === "cash"}
                    invalid={Boolean(errors.termDays)}
                    value={paymentMethod === "cash" ? "" : field.value}
                    onValueChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
              {errors.termDays && <FieldError>{errors.termDays.message}</FieldError>}
            </div>
            <div>
              <Label htmlFor="goods-receipt-due">Jatuh tempo</Label>
              <Input
                id="goods-receipt-due"
                className="mt-1"
                readOnly
                value={
                  paymentMethod === "credit" && dueDate(invoiceDate, termDays)
                    ? formatDate(dueDate(invoiceDate, termDays))
                    : EMPTY_PLACEHOLDER
                }
              />
            </div>
          </div>

          <div className="@container">
            <div className="overflow-x-auto" onKeyDown={nextFieldOnEnter}>
              <div
                aria-hidden="true"
                className={`hidden border-b border-line px-3 py-2 text-[0.6875rem] font-semibold tracking-wide text-ink-muted ${LINE_COLUMNS}`}
              >
                {LINE_HEADINGS.map((heading) => (
                  <span key={heading.text} className={heading.end ? "text-right" : undefined}>
                    {heading.text}
                    {heading.note && <span className="block font-normal">{heading.note}</span>}
                  </span>
                ))}
              </div>
              <div className="space-y-3 p-3 empty:hidden @3xl:space-y-0 @3xl:p-0">
                {fields.map((item, index) => (
                  <ReceiptLineRow
                    key={item.id}
                    id={`goods-receipt-line-${item.id}`}
                    index={index}
                    line={lines?.[index] ?? item}
                    priced={amounts?.lines[index]}
                    taxFree={taxMode === "none"}
                    errors={errors.lines?.[index]}
                    control={control}
                    register={register}
                    onRemove={() => remove(index)}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* The search sits in the product column, like the empty row of an invoice. */}
          <div className="px-3 py-2 md:pl-12">
            {linesError && <FieldError>{linesError}</FieldError>}
            <ProductSearchField onPick={add} disabled={fields.length >= MAX_LINES} />
          </div>

          <div className="ml-auto w-full max-w-sm space-y-3 p-3 text-sm tabular-nums">
            {preview.isError && request === debounced && <Alert>{pricingMessage(preview.error)}</Alert>}
            <div className="grid grid-cols-[8rem_1fr] items-start gap-2">
              <span className="pt-1.5 font-semibold text-ink">Sub total</span>
              <span className="rounded-lg border border-line bg-surface-muted px-3 py-1.5 text-right text-ink-muted">
                {amounts ? formatMoney(amounts.subtotalAmount) : EMPTY_PLACEHOLDER}
              </span>
              <label htmlFor="goods-receipt-discount" className="pt-1.5 font-semibold text-ink">
                Diskon faktur
              </label>
              <div>
                <Controller
                  control={control}
                  name="discountValue"
                  render={({ field }) => {
                    const Field = discountType === "percent" ? PercentInput : MoneyInput;
                    return (
                      <Field
                        key={discountType}
                        id="goods-receipt-discount"
                        allowEmpty
                        invalid={Boolean(errors.discountValue)}
                        value={field.value}
                        onValueChange={field.onChange}
                        onBlur={field.onBlur}
                      />
                    );
                  }}
                />
                <Controller
                  control={control}
                  name="discountType"
                  render={({ field }) => (
                    <DiscountTypeToggle label="Jenis diskon faktur" value={field.value} onChange={field.onChange} />
                  )}
                />
                {errors.discountValue && <FieldError>{errors.discountValue.message}</FieldError>}
              </div>
              <label htmlFor="goods-receipt-tax-amount" className="pt-1.5 font-semibold text-ink">
                PPN{taxMode === "included" && <span className="block text-xs font-normal">sudah termasuk</span>}
              </label>
              <Controller
                control={control}
                name="taxAmount"
                render={({ field }) => (
                  <MoneyInput
                    id="goods-receipt-tax-amount"
                    allowEmpty
                    disabled={taxMode === "none"}
                    placeholder={amounts ? formatMoney(amounts.taxAmount).replace(/^Rp\s*/, "") : ""}
                    value={field.value}
                    onValueChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
              {(
                [
                  ["otherCostAmount", "Biaya lainnya"],
                  ["cashbackAmount", "Cashback"],
                ] as const
              ).map(([name, text]) => (
                <Fragment key={name}>
                  <label htmlFor={`goods-receipt-${name}`} className="pt-1.5 font-semibold text-ink">
                    {text}
                  </label>
                  <Controller
                    control={control}
                    name={name}
                    render={({ field }) => (
                      <MoneyInput
                        id={`goods-receipt-${name}`}
                        allowEmpty
                        value={field.value}
                        onValueChange={field.onChange}
                        onBlur={field.onBlur}
                      />
                    )}
                  />
                </Fragment>
              ))}
              <label htmlFor="goods-receipt-notes" className="pt-1.5 font-semibold text-ink">
                Catatan
              </label>
              <Textarea id="goods-receipt-notes" rows={2} maxLength={500} {...register("notes")} />
            </div>
            {taxMode !== "none" && <FieldHint>PPN terisi otomatis. Ketik hanya jika beda pembulatan di faktur.</FieldHint>}
          </div>
        </Card>

        {/* Stays in view while a long invoice scrolls. On a phone the buttons own the bottom edge. */}
        <div className="z-5 mt-4 flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3 md:sticky md:bottom-0 md:shadow-md">
          <span className="text-xs text-ink-muted">Isian tersimpan sementara di browser ini.</span>
          <p className="text-base font-semibold text-brand-blue-dark tabular-nums">
            TOTAL {amounts ? formatMoney(amounts.totalAmount) : EMPTY_PLACEHOLDER}
          </p>
        </div>
      </form>
      <SupplierQuickAdd
        open={addingSupplier}
        onClose={() => setAddingSupplier(false)}
        onSaved={(supplierId) => {
          setValue("supplierId", supplierId, { shouldDirty: true, shouldValidate: true });
          setAddingSupplier(false);
        }}
      />
      <FormDraftDialog savedAt={draft.found?.savedAt} onResume={resumeDraft} onDiscard={draft.discard} />

      <Dialog
        open={confirming !== null}
        title="Simpan penerimaan barang?"
        busy={saving}
        onClose={() => setConfirming(null)}
      >
        {confirming && (
          <>
            {/* What cannot be taken back is shown before it is saved: the date and the products. */}
            <ul className="mb-3 max-h-48 overflow-y-auto text-sm text-ink">
              {confirming.values.lines.map((line, index) => (
                <li key={`${line.productId}-${index}`}>
                  {formatDecimalString(line.quantity)}{" "}
                  {line.units.find((unit) => unit.unitId === line.unitId)?.unitName} {line.productName}
                </li>
              ))}
            </ul>
            <p className="mb-2 text-sm text-ink">
              Diterima tanggal <strong>{formatDate(confirming.values.receiptDate)}</strong>.
            </p>
            <p className="text-sm text-ink">
              {confirming.values.lines.length} barang dari {supplierName}, total{" "}
              {formatMoney(confirming.amounts.totalAmount)}. Stok dan jurnal
              langsung tercatat{confirming.values.paymentMethod === "cash" ? " sebagai pembayaran tunai" : ""}, dan
              penerimaan belum bisa dibatalkan.
            </p>
          </>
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
