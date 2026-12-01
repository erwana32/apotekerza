import { z } from "zod";

/**
 * The username rule from api/openapi.yaml, spelled out in Indonesian for the
 * form's hint. The backend enforces the same rule and is the source of truth.
 */
export const USERNAME_PATTERN = /^[a-z0-9._-]{3,64}$/;

export const USERNAME_RULE =
  "Gunakan 3–64 karakter: huruf kecil, angka, titik, garis bawah, atau tanda hubung.";

/**
 * createUserFormSchema validates the create form. The password is typed twice
 * so a typo cannot lock the new user out; only `password` is sent to the API.
 * `isActive` has no control in create mode: a new account is always active.
 */
export const createUserFormSchema = z
  .object({
    username: z
      .string()
      .trim()
      .min(1, "Nama pengguna wajib diisi.")
      .regex(USERNAME_PATTERN, USERNAME_RULE),
    displayName: z.string().trim().min(1, "Nama tampilan wajib diisi."),
    password: z.string().min(8, "Kata sandi minimal 8 karakter."),
    confirmPassword: z.string().min(1, "Konfirmasi kata sandi wajib diisi."),
    isActive: z.boolean().default(true),
    groupIds: z.array(z.string()),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "Konfirmasi kata sandi tidak cocok.",
  });

export type CreateUserFormValues = z.infer<typeof createUserFormSchema>;

/**
 * editUserFormSchema has no password: a password is only set through "Atur
 * ulang kata sandi", which also ends the user's sessions. The username and
 * password keys are carried with defaults so both modes share one form state
 * type; they are never edited or sent.
 */
export const editUserFormSchema = z.object({
  username: z.string().default(""),
  displayName: z.string().trim().min(1, "Nama tampilan wajib diisi."),
  password: z.string().default(""),
  confirmPassword: z.string().default(""),
  isActive: z.boolean(),
  groupIds: z.array(z.string()),
});

export type EditUserFormValues = z.infer<typeof editUserFormSchema>;

/** The form state both modes share. */
export type UserFormValues = CreateUserFormValues;

export const defaultCreateUserFormValues: UserFormValues = {
  username: "",
  displayName: "",
  password: "",
  confirmPassword: "",
  isActive: true,
  groupIds: [],
};

/** What UserForm hands to its page once the values are valid. */
export type UserFormSubmitValues =
  | {
      mode: "create";
      username: string;
      displayName: string;
      password: string;
      groupIds: string[];
    }
  | {
      mode: "edit";
      displayName: string;
      isActive: boolean;
      groupIds: string[];
    };
