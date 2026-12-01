import { z } from "zod";

/**
 * A new password typed twice. It is shared by the Administrator's reset dialog
 * and the signed-in user's own password page, so the rule and the messages
 * cannot drift apart. The backend enforces the same 8-character minimum.
 */
export const newPasswordFormSchema = z
  .object({
    newPassword: z.string().min(8, "Kata sandi minimal 8 karakter."),
    confirmPassword: z.string().min(1, "Konfirmasi kata sandi wajib diisi."),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "Konfirmasi kata sandi tidak cocok.",
  });

export type NewPasswordFormValues = z.infer<typeof newPasswordFormSchema>;
