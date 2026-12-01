import { z } from "zod";

/**
 * The editable part of an access group. Validation messages are Indonesian
 * (apps/web/AGENTS.md); the backend repeats the same rules and is the source of
 * truth for the data.
 */
export const accessGroupFormSchema = z.object({
  name: z.string().trim().min(1, "Nama grup wajib diisi."),
  isActive: z.boolean(),
  permissions: z.array(z.string()),
});

export type AccessGroupFormValues = z.infer<typeof accessGroupFormSchema>;

/** defaultAccessGroupFormValues is the create form's starting state. */
export const defaultAccessGroupFormValues: AccessGroupFormValues = {
  name: "",
  isActive: true,
  permissions: [],
};
