import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { isApiError } from "@/shared/apiClient";
import { messageForError } from "@/shared/errorMessages";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent } from "@/shared/ui/Card";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";
import { Spinner } from "@/shared/ui/Spinner";

import {
  changeOwnPasswordFormSchema,
  defaultChangeOwnPasswordFormValues,
  type ChangeOwnPasswordFormValues,
} from "../schemas/changeOwnPasswordFormSchema";

export type ChangeOwnPasswordFormProps = {
  /** Calls ChangeOwnPassword; the page wires the mutation here. */
  onSubmit?: (values: ChangeOwnPasswordFormValues) => Promise<void> | void;
};

/**
 * ChangeOwnPasswordForm is the signed-in user's own password change. A wrong
 * current password answers INVALID_CREDENTIALS; that is a field problem, not a
 * session problem, so it is shown under the current-password field instead of
 * ending the session. On success the other devices are signed out and this
 * browser stays signed in.
 */
export function ChangeOwnPasswordForm({ onSubmit }: ChangeOwnPasswordFormProps) {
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

  const submit = handleSubmit(async (values) => {
    setChanged(false);
    if (!onSubmit) {
      return;
    }
    try {
      await onSubmit(values);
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
    <form className="space-y-6" onSubmit={submit} noValidate>
      {changed && (
        <Alert tone="info">
          Kata sandi berhasil diubah. Perangkat lain telah dikeluarkan dan peramban ini tetap
          masuk.
        </Alert>
      )}
      {errors.root?.message && <Alert>{errors.root.message}</Alert>}

      <Card>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="current-password">Kata sandi saat ini</Label>
            <Input
              id="current-password"
              type="password"
              className="mt-1"
              autoComplete="current-password"
              invalid={Boolean(errors.currentPassword)}
              aria-describedby={
                errors.currentPassword ? "current-password-error" : undefined
              }
              {...register("currentPassword")}
            />
            {errors.currentPassword && (
              <p id="current-password-error" className="mt-1 text-sm text-danger">
                {errors.currentPassword.message}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="new-password">Kata sandi baru</Label>
              <Input
                id="new-password"
                type="password"
                className="mt-1"
                autoComplete="new-password"
                invalid={Boolean(errors.newPassword)}
                aria-describedby={errors.newPassword ? "new-password-error" : undefined}
                {...register("newPassword")}
              />
              {errors.newPassword && (
                <p id="new-password-error" className="mt-1 text-sm text-danger">
                  {errors.newPassword.message}
                </p>
              )}
            </div>
            <div>
              <Label htmlFor="new-password-confirm">Konfirmasi kata sandi baru</Label>
              <Input
                id="new-password-confirm"
                type="password"
                className="mt-1"
                autoComplete="new-password"
                invalid={Boolean(errors.confirmPassword)}
                aria-describedby={
                  errors.confirmPassword ? "new-password-confirm-error" : undefined
                }
                {...register("confirmPassword")}
              />
              {errors.confirmPassword && (
                <p id="new-password-confirm-error" className="mt-1 text-sm text-danger">
                  {errors.confirmPassword.message}
                </p>
              )}
            </div>
          </div>

          <p className="text-sm text-ink-muted">
            Setelah kata sandi diubah, semua perangkat lain dikeluarkan. Peramban ini tetap masuk.
          </p>
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? <Spinner label="Menyimpan…" /> : "Simpan kata sandi baru"}
        </Button>
      </div>
    </form>
  );
}
