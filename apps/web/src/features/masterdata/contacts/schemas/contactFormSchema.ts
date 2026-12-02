import { z } from "zod";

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
    phone: z.string(),
    email: z.string(),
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
