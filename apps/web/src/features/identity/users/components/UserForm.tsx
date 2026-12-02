import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type Resolver } from "react-hook-form";

import { isApiError } from "@/shared/apiClient";
import { messageForCode, messageForError } from "@/shared/errorMessages";
import { Alert } from "@/shared/ui/Alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";
import { FieldError, FieldHint } from "@/shared/ui/FieldMessage";
import { FormToolbar } from "@/shared/components/FormToolbar";
import { Switch } from "@/shared/ui/Switch";
import { useUnsavedChangesWarning } from "@/shared/useUnsavedChangesWarning";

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
  groupIds: "Grup akses yang dipilih tidak valid. Periksa isian ini.",
};

export type UserFormProps = {
  mode: "create" | "edit";
  /** Every access group from ListAccessGroups. */
  groups: GroupOption[];
  /** Where "Batal" goes; without it the toolbar has no cancel button. */
  cancelTo?: string;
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
export function UserForm({ mode, groups, cancelTo, defaultValues, onSubmit }: UserFormProps) {
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting, isDirty },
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
  useUnsavedChangesWarning(isDirty && !isSubmitting);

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
    <form onSubmit={submit} noValidate>
      <FormToolbar
        editable={true}
        dirty={isDirty}
        pending={isSubmitting}
        submitLabel={mode === "create" ? "Simpan" : "Simpan perubahan"}
        cancelTo={cancelTo}
      />
      {errors.root?.message && <Alert className="mb-6">{errors.root.message}</Alert>}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Akun</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {mode === "create" ? (
              <div>
                <Label htmlFor="user-username" required>
                  Nama pengguna
                </Label>
                <Input
                  id="user-username"
                  className="mt-1"
                  autoComplete="off"
                  invalid={Boolean(errors.username)}
                  aria-describedby={errors.username ? "user-username-error" : "user-username-hint"}
                  {...register("username")}
                />
                {errors.username ? (
                  <FieldError id="user-username-error">{errors.username.message}</FieldError>
                ) : (
                  <FieldHint id="user-username-hint">{USERNAME_RULE}</FieldHint>
                )}
              </div>
            ) : (
              <div>
                <p className="text-sm font-medium text-ink">Nama pengguna</p>
                <p className="mt-1 text-sm text-ink">{defaultValues.username}</p>
                <FieldHint>Nama pengguna tidak dapat diubah setelah akun dibuat.</FieldHint>
              </div>
            )}

            <div>
              <Label htmlFor="user-display-name" required>
                Nama tampilan
              </Label>
              <Input
                id="user-display-name"
                className="mt-1"
                invalid={Boolean(errors.displayName)}
                aria-describedby={errors.displayName ? "user-display-name-error" : undefined}
                {...register("displayName")}
              />
              {errors.displayName && (
                <FieldError id="user-display-name-error">{errors.displayName.message}</FieldError>
              )}
            </div>

            {mode === "create" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="user-password" required>
                    Kata sandi
                  </Label>
                  <Input
                    id="user-password"
                    type="password"
                    className="mt-1"
                    autoComplete="new-password"
                    invalid={Boolean(errors.password)}
                    aria-describedby={errors.password ? "user-password-error" : undefined}
                    {...register("password")}
                  />
                  {errors.password ? (
                    <FieldError id="user-password-error">{errors.password.message}</FieldError>
                  ) : (
                    <FieldHint>Minimal 8 karakter.</FieldHint>
                  )}
                </div>
                <div>
                  <Label htmlFor="user-password-confirm" required>
                    Konfirmasi kata sandi
                  </Label>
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
                    <FieldError id="user-password-confirm-error">
                      {errors.confirmPassword.message}
                    </FieldError>
                  )}
                </div>
              </div>
            )}

            {mode === "edit" && (
              <Switch
                label="Aktif"
                description="Menonaktifkan akun mengakhiri semua sesinya. Pengguna tidak pernah dihapus."
                {...register("isActive")}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Grup akses</CardTitle>
          </CardHeader>
          <CardContent>
            <FieldHint className="mt-0 mb-3">
              Izin pengguna adalah gabungan izin dari semua grup yang dipilih.
            </FieldHint>
            <GroupCheckboxList
              aria-describedby={errors.groupIds ? "user-groups-error" : undefined}
              groups={groups}
              value={groupIds}
              onChange={(next) => setValue("groupIds", next, { shouldDirty: true, shouldValidate: true })}
            />
            {errors.groupIds && (
              <FieldError id="user-groups-error">{errors.groupIds.message}</FieldError>
            )}
          </CardContent>
        </Card>
      </div>
    </form>
  );
}
