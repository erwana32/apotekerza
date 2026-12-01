import { z } from "zod";

/**
 * The signed-in user changes their own password (ChangeOwnPassword). The
 * current password is required: the server verifies it and answers
 * INVALID_CREDENTIALS, which the form shows next to this field.
 */
export const changeOwnPasswordFormSchema = z
  .object({
    currentPassword: z.string().min(1, "Kata sandi saat ini wajib diisi."),
    newPassword: z.string().min(8, "Kata sandi baru minimal 8 karakter."),
    confirmPassword: z.string().min(1, "Konfirmasi kata sandi baru wajib diisi."),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "Konfirmasi kata sandi tidak cocok.",
  });

export type ChangeOwnPasswordFormValues = z.infer<typeof changeOwnPasswordFormSchema>;

export const defaultChangeOwnPasswordFormValues: ChangeOwnPasswordFormValues = {
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
};
