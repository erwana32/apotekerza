import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type Resolver } from "react-hook-form";

import { isApiError } from "@/shared/apiClient";
import { messageForCode, messageForError } from "@/shared/errorMessages";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent } from "@/shared/ui/Card";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";
import { Spinner } from "@/shared/ui/Spinner";

import {
  createUserFormSchema,
  editUserFormSchema,
  USERNAME_RULE,
  type UserFormSubmitValues,
  type UserFormValues,
} from "../schemas/userFormSchema";

import { GroupCheckboxList, type GroupOption } from "./GroupCheckboxList";

/**
 * Field-scoped Indonesian messages. `VALIDATION_FAILED` carries `details.field`
 * and an English `reason`; the frontend maps the field itself and never shows
 * the reason (apps/web/AGENTS.md, "UI language").
 */
const FIELD_MESSAGES: Record<string, string> = {
  username: `Nama pengguna tidak valid. ${USERNAME_RULE}`,
  displayName: "Nama tampilan wajib diisi.",
  password: "Kata sandi minimal 8 karakter.",
  groupIds: "Grup akses yang dipilih tidak valid.",
};

export type UserFormProps = {
  mode: "create" | "edit";
  /** Every access group from ListAccessGroups. */
  groups: GroupOption[];
  defaultValues: UserFormValues;
  onSubmit?: (values: UserFormSubmitValues) => Promise<void> | void;
};

/**
 * UserForm is the create and edit form of a user. Create asks for the username
 * and the password twice; edit deliberately has no password field, because a
 * password is only replaced through "Atur ulang kata sandi", which also ends
 * the user's sessions. A user is deactivated with the active switch, never
 * deleted.
 */
export function UserForm({ mode, groups, defaultValues, onSubmit }: UserFormProps) {
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<UserFormValues>({
    // The two modes validate different fields, so the resolver follows the
    // mode. Both parse into the same UserFormValues; the cast only bridges the
    // mode-specific input types (a hidden field is optional on input).
    resolver: zodResolver(
      mode === "create" ? createUserFormSchema : editUserFormSchema,
    ) as unknown as Resolver<UserFormValues>,
    defaultValues,
  });

  const groupIds = watch("groupIds") ?? [];

  const submit = handleSubmit(async (values) => {
    if (!onSubmit) {
      return;
    }
    try {
      if (mode === "create") {
        await onSubmit({
          mode: "create",
          username: values.username,
          displayName: values.displayName,
          password: values.password,
          groupIds: values.groupIds,
        });
      } else {
        await onSubmit({
          mode: "edit",
          displayName: values.displayName,
          isActive: values.isActive,
          groupIds: values.groupIds,
        });
      }
    } catch (error) {
      if (isApiError(error) && error.code === "USERNAME_TAKEN") {
        setError("username", { message: messageForCode(error.code) });
        return;
      }
      if (isApiError(error) && error.code === "LAST_ADMINISTRATOR") {
        setError("root", { message: messageForCode(error.code) });
        return;
      }
      const field = isApiError(error) ? error.details.field : undefined;
      if (typeof field === "string" && Object.hasOwn(FIELD_MESSAGES, field)) {
        setError(field as keyof UserFormValues, { message: FIELD_MESSAGES[field] });
        return;
      }
      setError("root", { message: messageForError(error) });
    }
  });

  return (
    <form className="space-y-6" onSubmit={submit} noValidate>
      {errors.root?.message && <Alert>{errors.root.message}</Alert>}

      <Card>
        <CardContent className="space-y-4">
          {mode === "create" ? (
            <div>
              <Label htmlFor="user-username">Nama pengguna</Label>
              <Input
                id="user-username"
                className="mt-1"
                autoComplete="off"
                invalid={Boolean(errors.username)}
                aria-describedby={errors.username ? "user-username-error" : "user-username-hint"}
                {...register("username")}
              />
              {errors.username ? (
                <p id="user-username-error" className="mt-1 text-sm text-danger">
                  {errors.username.message}
                </p>
              ) : (
                <p id="user-username-hint" className="mt-1 text-sm text-ink-muted">
                  {USERNAME_RULE}
                </p>
              )}
            </div>
          ) : (
            <div>
              <p className="text-sm font-medium text-ink">Nama pengguna</p>
              <p className="mt-1 text-sm text-ink">{defaultValues.username}</p>
              <p className="mt-1 text-sm text-ink-muted">
                Nama pengguna tidak dapat diubah setelah akun dibuat.
              </p>
            </div>
          )}

          <div>
            <Label htmlFor="user-display-name">Nama tampilan</Label>
            <Input
              id="user-display-name"
              className="mt-1"
              invalid={Boolean(errors.displayName)}
              aria-describedby={errors.displayName ? "user-display-name-error" : undefined}
              {...register("displayName")}
            />
            {errors.displayName && (
              <p id="user-display-name-error" className="mt-1 text-sm text-danger">
                {errors.displayName.message}
              </p>
            )}
          </div>

          {mode === "create" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="user-password">Kata sandi</Label>
                <Input
                  id="user-password"
                  type="password"
                  className="mt-1"
                  autoComplete="new-password"
                  invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? "user-password-error" : undefined}
                  {...register("password")}
                />
                {errors.password && (
                  <p id="user-password-error" className="mt-1 text-sm text-danger">
                    {errors.password.message}
                  </p>
                )}
              </div>
              <div>
                <Label htmlFor="user-password-confirm">Konfirmasi kata sandi</Label>
                <Input
                  id="user-password-confirm"
                  type="password"
                  className="mt-1"
                  autoComplete="new-password"
                  invalid={Boolean(errors.confirmPassword)}
                  aria-describedby={
                    errors.confirmPassword ? "user-password-confirm-error" : undefined
                  }
                  {...register("confirmPassword")}
                />
                {errors.confirmPassword && (
                  <p id="user-password-confirm-error" className="mt-1 text-sm text-danger">
                    {errors.confirmPassword.message}
                  </p>
                )}
              </div>
            </div>
          )}

          <div>
            <Label htmlFor="user-groups">Grup akses</Label>
            <p className="text-sm text-ink-muted">
              Izin pengguna adalah gabungan izin dari semua grup yang dipilih.
            </p>
            <GroupCheckboxList
              groups={groups}
              value={groupIds}
              onChange={(next) => setValue("groupIds", next, { shouldDirty: true, shouldValidate: true })}
            />
            {errors.groupIds && (
              <p id="user-groups-error" className="mt-1 text-sm text-danger">
                {errors.groupIds.message}
              </p>
            )}
          </div>

          {mode === "edit" && (
            <div>
              <Label htmlFor="user-active">Status</Label>
              <label className="mt-1 flex items-center gap-2 text-sm text-ink">
                <input
                  id="user-active"
                  type="checkbox"
                  className="size-4 accent-brand-blue-dark"
                  {...register("isActive")}
                />
                Aktif
              </label>
              <p className="mt-1 text-sm text-ink-muted">
                Menonaktifkan akun mengakhiri semua sesinya. Pengguna tidak pernah dihapus.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? (
            <Spinner label="Menyimpan…" />
          ) : mode === "create" ? (
            "Simpan"
          ) : (
            "Simpan perubahan"
          )}
        </Button>
      </div>
    </form>
  );
}
