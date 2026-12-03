import { z } from "zod";

/** An Indonesian mobile number, digits only: 08 and 10 to 13 digits in all (the API checks the same). */
export const PHONE_PATTERN = /^08\d{8,11}$/;
export const PHONE_RULE = "Nomor telepon harus diawali 08 dan terdiri dari 10 sampai 13 angka.";

/** A plain address (the API checks the same): letters, digits, and . _ % + - in the name, never first, last, or doubled. */
export const EMAIL_PATTERN =
  /^[A-Za-z0-9]+([._%+-][A-Za-z0-9]+)*@([A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/;
export const EMAIL_RULE = "Format email tidak valid. Contoh: nama@contoh.id";

/** digitsOnly keeps what a phone box may hold: digits, at most 13 (spaces and dashes of a pasted number go). */
export function digitsOnly(value: string): string {
  return value.replace(/\D/g, "").slice(0, 13);
}

/**
 * contactFormSchema enforces the role rules of `masterdata_contacts`: at least
 * one of supplier/customer, and PBF only on a supplier. The backend enforces
 * the same rules; these messages keep the form understandable in Indonesian.
 */
export const contactFormSchema = z
  .object({
    name: z.string().trim().min(1, "Nama kontak wajib diisi."),
    isSupplier: z.boolean(),
    isCustomer: z.boolean(),
    isPbf: z.boolean(),
    address: z.string(),
    phone: z.string().refine((value) => value === "" || PHONE_PATTERN.test(value), PHONE_RULE),
    email: z
      .string()
      .refine((value) => value === "" || (value.length <= 254 && EMAIL_PATTERN.test(value)), EMAIL_RULE),
    notes: z.string(),
    isActive: z.boolean(),
  })
  .refine((values) => values.isSupplier || values.isCustomer, {
    path: ["isSupplier"],
    message: "Pilih minimal satu peran: pemasok atau pelanggan.",
  })
  .refine((values) => !values.isPbf || values.isSupplier, {
    path: ["isPbf"],
    message: "PBF hanya dapat dipilih untuk pemasok.",
  });

export type ContactFormValues = z.infer<typeof contactFormSchema>;

export const defaultContactFormValues: ContactFormValues = {
  name: "",
  isSupplier: false,
  isCustomer: false,
  isPbf: false,
  address: "",
  phone: "",
  email: "",
  notes: "",
  isActive: true,
};
