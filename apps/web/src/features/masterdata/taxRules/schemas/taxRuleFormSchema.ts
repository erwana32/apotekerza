import { z } from "zod";

/** The `Percent` schema of api/openapi.yaml: a decimal string, 0 to 100. */
export const PERCENT_PATTERN = /^([0-9]+)(?:\.([0-9]{1,2}))?$/;

export const PERCENT_RULE =
  "Gunakan angka 0 sampai 100, maksimal dua desimal dengan titik (misalnya 11.00).";

/**
 * isPercentInRange validates the upper bound on the string, using BigInt for
 * the whole part so a decimal string never becomes a floating-point number.
 */
export function isPercentInRange(value: string): boolean {
  const match = PERCENT_PATTERN.exec(value.trim());
  if (!match) {
    return false;
  }
  const whole = BigInt(match[1]);
  const fraction = match[2] ?? "";
  if (whole > 100n) {
    return false;
  }
  return whole !== 100n || !/[1-9]/.test(fraction);
}

/** taxRuleFormSchema validates the create and edit form with Indonesian text. */
export const taxRuleFormSchema = z.object({
  name: z.string().trim().min(1, "Nama aturan pajak wajib diisi."),
  ratePercent: z
    .string()
    .trim()
    .min(1, "Tarif wajib diisi.")
    .regex(PERCENT_PATTERN, PERCENT_RULE)
    .refine(isPercentInRange, "Tarif tidak boleh lebih dari 100%."),
  isActive: z.boolean(),
});

export type TaxRuleFormValues = z.infer<typeof taxRuleFormSchema>;

export const defaultTaxRuleFormValues: TaxRuleFormValues = {
  name: "",
  ratePercent: "",
  isActive: true,
};
