import { z } from "zod";

import type { Product, ReceiveGoodsRequest } from "@/shared/api/types";

import { isPositive } from "../receiptMath";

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
    totalAmount: z.string(),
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
    if (line.totalAmount === "") {
      fail("totalAmount", "Isi total harga. Barang bonus diisi 0.");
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
    totalAmount: "",
    batchNumber: "",
    expiryDate: "",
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
    lines: values.lines.map((line) => ({
      productId: line.productId,
      unitId: line.unitId,
      quantity: line.quantity,
      totalAmount: line.totalAmount,
      batchNumber: line.tracksBatch ? line.batchNumber.trim() : undefined,
      expiryDate: line.tracksBatch ? line.expiryDate : undefined,
    })),
  };
}
