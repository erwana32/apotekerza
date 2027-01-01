import { z } from "zod";

/** The reason of a cancellation: the same rule as the API and the database. */
export const cancelReceiptFormSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, "Alasan pembatalan wajib diisi.")
    .max(200, "Alasan paling banyak 200 karakter."),
});

export type CancelReceiptFormValues = z.infer<typeof cancelReceiptFormSchema>;
