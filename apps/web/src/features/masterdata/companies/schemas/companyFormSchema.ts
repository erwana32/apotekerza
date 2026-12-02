import { z } from "zod";

/**
 * companyFormSchema covers the editable company fields of UpdateCompanyRequest.
 * `parentId` is deliberately absent: branch (cabang) creation is deferred and
 * the API does not accept it here.
 */
export const companyFormSchema = z.object({
  name: z.string().trim().min(1, "Nama apotek wajib diisi."),
  licenceNumber: z.string(),
  pharmacistInCharge: z.string(),
  pharmacistSipaNumber: z.string(),
  pharmacistStraNumber: z.string(),
  address: z.string(),
  phone: z.string(),
  email: z.string(),
  isActive: z.boolean(),
});

export type CompanyFormValues = z.infer<typeof companyFormSchema>;
