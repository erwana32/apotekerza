import { z } from "zod";

/** The longest name of a small master; the Go domain and the database CHECK say the same. */
export const MASTER_NAME_MAX_LENGTH = 60;

/**
 * masterFormSchema is the form of a small master (Kategori produk, Satuan,
 * Gudang, Rak): a name, trimmed, 1 to 60 characters, and the active flag.
 * Gudang additionally has an optional kepala gudang (head of warehouse), trimmed
 * and at most 80 characters; the other small masters leave it unset. The name
 * rule is written three times with the same cases: here, in the Go domain
 * (`ValidateMasterName`) and as the CHECK of the table
 * (docs/design-system.md, section 10, item 8).
 */
export const masterFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Nama wajib diisi.")
    .max(MASTER_NAME_MAX_LENGTH, `Nama paling banyak ${MASTER_NAME_MAX_LENGTH} karakter.`),
  isActive: z.boolean(),
  // Gudang's kepala gudang: optional, trimmed, at most 80 characters. An empty
  // value is not stored (sent as absent, so the server stores NULL).
  headName: z.string().trim().max(80, "Kepala gudang paling banyak 80 karakter.").optional(),
});

export type MasterFormValues = z.infer<typeof masterFormSchema>;
