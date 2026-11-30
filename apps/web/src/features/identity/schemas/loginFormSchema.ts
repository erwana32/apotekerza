import { z } from "zod";

/**
 * Login form schema. Validation messages are Indonesian and shown next to the
 * field (apps/web/AGENTS.md, "Forms").
 */
export const loginFormSchema = z.object({
  username: z.string().trim().min(1, "Nama pengguna wajib diisi."),
  password: z.string().min(1, "Kata sandi wajib diisi."),
});

export type LoginFormValues = z.infer<typeof loginFormSchema>;
