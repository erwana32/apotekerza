import { z } from "zod";

import type { PreviewGoodsReceiptRequest, Product, ReceiveGoodsRequest } from "@/shared/api/types";

import { isAbove100, isPositive } from "../receiptMath";

export const MAX_LINES = 100;

/** Today in Asia/Jakarta as `YYYY-MM-DD`, the date the server gives a receipt. */
export function todayInJakarta(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(now);
}

const lineSchema = z
  .object({
    productId: z.string(),
    // Shown on the line, not sent.
    productName: z.string(),
    productCode: z.string(),
    tracksBatch: z.boolean(),
    units: z.array(z.object({ unitId: z.string(), unitName: z.string(), conversionFactor: z.number() })),
    unitId: z.string(),
    quantity: z.string(),
    unitPrice: z.string(),
    discountType: z.enum(["percent", "amount"]),
    discountValue: z.string(),
    batchNumber: z.string(),
    expiryDate: z.string(),
  })
  // One refinement for the whole line, so every problem shows at once.
  .superRefine((line, context) => {
    const fail = (path: string, message: string) =>
      context.addIssue({ code: "custom", path: [path], message });
    if (!line.unitId) {
      fail("unitId", "Pilih satuan.");
    }
    if (!isPositive(line.quantity)) {
      fail("quantity", "Jumlah harus lebih dari nol.");
    }
    if (line.unitPrice === "") {
      fail("unitPrice", "Isi harga satuan. Barang bonus diisi 0.");
    }
    // A string comparison would be wrong; the value has at most 2 decimals.
    if (line.discountType === "percent" && isAbove100(line.discountValue)) {
      fail("discountValue", "Diskon paling banyak 100%.");
    }
    if (!line.tracksBatch) {
      return;
    }
    if (!line.batchNumber.trim()) {
      fail("batchNumber", "Nomor batch wajib diisi untuk produk ini.");
    } else if (line.batchNumber.trim().length > 50) {
      fail("batchNumber", "Nomor batch paling banyak 50 karakter.");
    }
    if (!line.expiryDate) {
      fail("expiryDate", "Tanggal kedaluwarsa wajib diisi untuk produk ini.");
    } else if (line.expiryDate < todayInJakarta()) {
      fail("expiryDate", "Batch ini sudah kedaluwarsa dan tidak bisa diterima.");
    }
  });

export const goodsReceiptFormSchema = z.object({
  supplierId: z.string().min(1, "Pilih pemasok."),
  supplierReference: z.string().trim().max(50, "Paling banyak 50 karakter."),
  taxMode: z.enum(["excluded", "included", "none"]),
  /** The PPN written on the invoice when it differs by rounding, or empty. */
  taxAmount: z.string(),
  lines: z
    .array(lineSchema)
    .min(1, "Tambahkan minimal satu barang.")
    .max(MAX_LINES, `Paling banyak ${MAX_LINES} barang dalam satu penerimaan.`),
});

export type GoodsReceiptFormValues = z.infer<typeof goodsReceiptFormSchema>;
export type GoodsReceiptFormLine = GoodsReceiptFormValues["lines"][number];

export const defaultGoodsReceiptFormValues: GoodsReceiptFormValues = {
  supplierId: "",
  supplierReference: "",
  taxMode: "excluded",
  taxAmount: "",
  lines: [],
};

/** A new line of a product. With several units the user must choose one. */
export function lineForProduct(product: Product): GoodsReceiptFormLine {
  return {
    productId: product.id,
    productName: product.name,
    productCode: product.code,
    tracksBatch: product.tracksBatch,
    units: [...product.units]
      .sort((a, b) => b.conversionFactor - a.conversionFactor)
      .map(({ unitId, unitName, conversionFactor }) => ({ unitId, unitName, conversionFactor })),
    unitId: product.units.length === 1 ? product.units[0].unitId : "",
    quantity: "",
    unitPrice: "",
    discountType: "percent",
    discountValue: "",
    batchNumber: "",
    expiryDate: "",
  };
}

const pricedFields = (line: GoodsReceiptFormLine) => ({
  unitPrice: line.unitPrice,
  discountType: line.discountType,
  discountValue: line.discountValue || "0",
});

const taxFields = (values: Pick<GoodsReceiptFormValues, "taxMode" | "taxAmount">) => ({
  taxMode: values.taxMode,
  taxAmount: values.taxMode !== "none" && values.taxAmount !== "" ? values.taxAmount : undefined,
});

/** The request of a preview, or null while a line has no quantity or price. */
export function toPreviewRequest(
  values: Pick<GoodsReceiptFormValues, "taxMode" | "taxAmount" | "lines">,
): PreviewGoodsReceiptRequest | null {
  const complete = values.lines.every((line) => isPositive(line.quantity) && line.unitPrice !== "");
  if (values.lines.length === 0 || !complete) {
    return null;
  }
  return {
    ...taxFields(values),
    lines: values.lines.map((line) => ({
      productId: line.productId,
      quantity: line.quantity,
      ...pricedFields(line),
    })),
  };
}

export function toReceiveGoodsRequest(
  values: GoodsReceiptFormValues,
  clientRequestId: string,
): ReceiveGoodsRequest {
  return {
    clientRequestId,
    supplierId: values.supplierId,
    supplierReference: values.supplierReference.trim() || undefined,
    ...taxFields(values),
    lines: values.lines.map((line) => ({
      productId: line.productId,
      unitId: line.unitId,
      quantity: line.quantity,
      ...pricedFields(line),
      batchNumber: line.tracksBatch ? line.batchNumber.trim() : undefined,
      expiryDate: line.tracksBatch ? line.expiryDate : undefined,
    })),
  };
}
