import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";

import { isApiError } from "@/shared/apiClient";
import { messageForError } from "@/shared/errorMessages";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Dialog } from "@/shared/ui/Dialog";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";
import { FieldError, FieldHint } from "@/shared/ui/FieldMessage";

import {
  newPasswordFormSchema,
  type NewPasswordFormValues,
} from "../schemas/passwordFormSchema";

export type ResetUserPasswordDialogProps = {
  open: boolean;
  /** The affected account, shown in the dialog title. */
  username: string;
  /** True when the Administrator resets their own password. */
  isSelf: boolean;
  onClose: () => void;
  /** Stores the new password; the parent shows the success message. */
  onReset: (newPassword: string) => Promise<void>;
};

/**
 * ResetUserPasswordDialog is the Administrator's "Atur ulang kata sandi" action
 * (ResetUserPassword). Resetting ends every session of the account, so the
 * dialog says so before the submit; for the Administrator's own account it says
 * the current session ends too, which means signing in again.
 */
export function ResetUserPasswordDialog({
  open,
  username,
  isSelf,
  onClose,
  onReset,
}: ResetUserPasswordDialogProps) {
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<NewPasswordFormValues>({
    resolver: zodResolver(newPasswordFormSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
  });

  useEffect(() => {
    if (open) {
      reset({ newPassword: "", confirmPassword: "" });
    }
  }, [open, reset]);

  const submit = handleSubmit(async (values) => {
    try {
      await onReset(values.newPassword);
      onClose();
    } catch (error) {
      if (isApiError(error) && error.code === "VALIDATION_FAILED") {
        setError("newPassword", { message: "Kata sandi minimal 8 karakter." });
        return;
      }
      setError("root", { message: messageForError(error) });
    }
  });

  return (
    <Dialog open={open} title={`Atur ulang kata sandi ${username}`} onClose={onClose} busy={isSubmitting}>
      <form className="space-y-4" onSubmit={submit} noValidate>
        <Alert tone="warning">
          {isSelf
            ? "Anda mengatur ulang kata sandi akun Anda sendiri. Sesi Anda saat ini akan berakhir dan Anda harus masuk kembali."
            : "Semua sesi pengguna ini akan diakhiri setelah kata sandi diatur ulang."}
        </Alert>

        {errors.root?.message && <Alert>{errors.root.message}</Alert>}

        <div>
          <Label htmlFor="reset-new-password" required>
            Kata sandi baru
          </Label>
          <Input
            id="reset-new-password"
            type="password"
            className="mt-1"
            autoComplete="new-password"
            invalid={Boolean(errors.newPassword)}
            aria-describedby={errors.newPassword ? "reset-new-password-error" : undefined}
            {...register("newPassword")}
          />
          {errors.newPassword ? (
            <FieldError id="reset-new-password-error">
              {errors.newPassword.message}
            </FieldError>
          ) : (
            <FieldHint>Minimal 8 karakter.</FieldHint>
          )}
        </div>

        <div>
          <Label htmlFor="reset-password-confirm" required>
            Konfirmasi kata sandi baru
          </Label>
          <Input
            id="reset-password-confirm"
            type="password"
            className="mt-1"
            autoComplete="new-password"
            invalid={Boolean(errors.confirmPassword)}
            aria-describedby={
              errors.confirmPassword ? "reset-password-confirm-error" : undefined
            }
            {...register("confirmPassword")}
          />
          {errors.confirmPassword && (
            <FieldError id="reset-password-confirm-error">
              {errors.confirmPassword.message}
            </FieldError>
          )}
        </div>

        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="danger" loading={isSubmitting}>
            {isSubmitting ? "Menyimpan…" : "Atur ulang kata sandi"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
