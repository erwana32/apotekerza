import { z } from "zod";

export const MONTHS_RANGE_MESSAGE = "Isi angka 0 sampai 120.";

/** The same limits as the Go definition and openapi.yaml. */
const months = z
  .string()
  .refine((value) => /^\d+$/.test(value) && Number(value) <= 120, { message: MONTHS_RANGE_MESSAGE });

export const generalSettingsFormSchema = z.object({
  blockReceiptNearExpiry: z.boolean(),
  receiptMinExpiryMonths: months,
  blockSaleNearExpiry: z.boolean(),
  saleMinExpiryMonths: months,
  /** Empty means new products start without a tax rule. */
  defaultTaxRuleId: z.string(),
});

export type GeneralSettingsFormValues = z.infer<typeof generalSettingsFormSchema>;
