import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";

import { isApiError } from "@/shared/apiClient";
import { messageForError } from "@/shared/errorMessages";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Dialog } from "@/shared/ui/Dialog";
import { FieldError, FieldHint } from "@/shared/ui/FieldMessage";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";

import { useChangeOwnPassword } from "../hooks/useChangeOwnPassword";
import {
  changeOwnPasswordFormSchema,
  defaultChangeOwnPasswordFormValues,
  type ChangeOwnPasswordFormValues,
} from "../schemas/changeOwnPasswordFormSchema";

export type ChangeOwnPasswordDialogProps = {
  open: boolean;
  onClose: () => void;
};

/**
 * ChangeOwnPasswordDialog is the signed-in user's own password change, opened
 * from the account menu (a few fields do not need a page of their own). A wrong
 * current password answers INVALID_CREDENTIALS; that is a field problem, not a
 * session problem, so it is shown under the current-password field instead of
 * ending the session. On success the other devices are signed out and this
 * browser stays signed in, which the dialog says before it closes.
 */
export function ChangeOwnPasswordDialog({ open, onClose }: ChangeOwnPasswordDialogProps) {
  const changePassword = useChangeOwnPassword();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangeOwnPasswordFormValues>({
    resolver: zodResolver(changeOwnPasswordFormSchema),
    defaultValues: defaultChangeOwnPasswordFormValues,
  });
  const [changed, setChanged] = useState(false);

  // Each time the dialog opens it starts empty, so no old password is kept in the fields.
  useEffect(() => {
    if (open) {
      reset(defaultChangeOwnPasswordFormValues);
      setChanged(false);
    }
  }, [open, reset]);

  const submit = handleSubmit(async (values) => {
    try {
      await changePassword.mutateAsync({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      reset(defaultChangeOwnPasswordFormValues);
      setChanged(true);
    } catch (error) {
      if (isApiError(error) && error.code === "INVALID_CREDENTIALS") {
        setError("currentPassword", { message: "Kata sandi saat ini salah." });
        return;
      }
      if (isApiError(error) && error.code === "VALIDATION_FAILED") {
        setError("newPassword", { message: "Kata sandi baru minimal 8 karakter." });
        return;
      }
      setError("root", { message: messageForError(error) });
    }
  });

  return (
    <Dialog open={open} title="Ubah kata sandi" onClose={onClose} busy={isSubmitting}>
      {changed ? (
        <div className="space-y-4">
          <Alert tone="success">
            Kata sandi berhasil diubah. Perangkat lain telah dikeluarkan dan peramban ini tetap
            masuk.
          </Alert>
          <div className="flex justify-end">
            <Button onClick={onClose}>Selesai</Button>
          </div>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={submit} noValidate>
          {errors.root?.message && <Alert>{errors.root.message}</Alert>}

          <div>
            <Label htmlFor="current-password" required>
              Kata sandi saat ini
            </Label>
            <Input
              id="current-password"
              type="password"
              className="mt-1"
              autoComplete="current-password"
              invalid={Boolean(errors.currentPassword)}
              aria-describedby={errors.currentPassword ? "current-password-error" : undefined}
              {...register("currentPassword")}
            />
            {errors.currentPassword && (
              <FieldError id="current-password-error">{errors.currentPassword.message}</FieldError>
            )}
          </div>

          <div>
            <Label htmlFor="new-password" required>
              Kata sandi baru
            </Label>
            <Input
              id="new-password"
              type="password"
              className="mt-1"
              autoComplete="new-password"
              invalid={Boolean(errors.newPassword)}
              aria-describedby={errors.newPassword ? "new-password-error" : undefined}
              {...register("newPassword")}
            />
            {errors.newPassword ? (
              <FieldError id="new-password-error">{errors.newPassword.message}</FieldError>
            ) : (
              <FieldHint>Minimal 8 karakter.</FieldHint>
            )}
          </div>

          <div>
            <Label htmlFor="new-password-confirm" required>
              Konfirmasi kata sandi baru
            </Label>
            <Input
              id="new-password-confirm"
              type="password"
              className="mt-1"
              autoComplete="new-password"
              invalid={Boolean(errors.confirmPassword)}
              aria-describedby={errors.confirmPassword ? "new-password-confirm-error" : undefined}
              {...register("confirmPassword")}
            />
            {errors.confirmPassword && (
              <FieldError id="new-password-confirm-error">{errors.confirmPassword.message}</FieldError>
            )}
          </div>

          <FieldHint>Perangkat lain akan dikeluarkan. Peramban ini tetap masuk.</FieldHint>

          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
              Batal
            </Button>
            <Button type="submit" loading={isSubmitting}>
              {isSubmitting ? "Menyimpan…" : "Simpan kata sandi"}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
