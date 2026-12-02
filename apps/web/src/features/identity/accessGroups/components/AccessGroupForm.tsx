import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { isApiError } from "@/shared/apiClient";
import { messageForCode, messageForError } from "@/shared/errorMessages";
import { Alert } from "@/shared/ui/Alert";
import { Badge } from "@/shared/ui/Badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";
import { FieldError } from "@/shared/ui/FieldMessage";
import { FormToolbar } from "@/shared/components/FormToolbar";
import { Switch } from "@/shared/ui/Switch";
import { useUnsavedChangesWarning } from "@/shared/useUnsavedChangesWarning";

import { isHighPrivilegePermission } from "../permissionWarnings";
import {
  accessGroupFormSchema,
  defaultAccessGroupFormValues,
  type AccessGroupFormValues,
} from "../schemas/accessGroupFormSchema";

import { PermissionChecklist } from "./PermissionChecklist";

export type AccessGroupFormProps = {
  mode: "create" | "edit";
  /** Every permission from `ListPermissions`. */
  permissions: string[];
  defaultValues?: AccessGroupFormValues;
  /** Read-only view of the built-in Administrator group. */
  readOnly?: boolean;
  /** Where "Batal" goes; without it the toolbar has no cancel button. */
  cancelTo?: string;
  /** Show the built-in explanation; default true in read-only mode. */
  showBuiltinNotice?: boolean;
  onSubmit?: (values: AccessGroupFormValues) => Promise<void> | void;
};

/**
 * AccessGroupForm is the create/edit form of an access group. Its permission
 * checklist warns about Administrator-equivalent permissions and, once the
 * Administrator ticks one, shows a non-blocking confirmation hint above the
 * buttons. The built-in Administrator group is rendered read-only.
 */
export function AccessGroupForm({
  mode,
  permissions,
  defaultValues,
  readOnly = false,
  cancelTo,
  showBuiltinNotice = readOnly,
  onSubmit,
}: AccessGroupFormProps) {
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<AccessGroupFormValues>({
    resolver: zodResolver(accessGroupFormSchema),
    defaultValues: defaultValues ?? defaultAccessGroupFormValues,
  });

  useUnsavedChangesWarning(isDirty && !isSubmitting && !readOnly);
  const [hintArmed, setHintArmed] = useState(false);
  const selectedPermissions = watch("permissions") ?? [];
  const highPrivileges = selectedPermissions.filter(isHighPrivilegePermission);
  const showHint = !readOnly && hintArmed && highPrivileges.length > 0;

  const onPermissionsChange = (next: string[]) => {
    const addedHighPrivilege = next.some(
      (code) => isHighPrivilegePermission(code) && !selectedPermissions.includes(code),
    );
    if (addedHighPrivilege) {
      setHintArmed(true);
    }
    setValue("permissions", next, { shouldDirty: true, shouldValidate: true });
  };

  const submit = handleSubmit(async (values) => {
    if (!onSubmit) {
      return;
    }
    try {
      await onSubmit(values);
    } catch (error) {
      if (isApiError(error) && error.code === "ACCESS_GROUP_NAME_TAKEN") {
        setError("name", { message: messageForCode(error.code) });
        return;
      }
      if (isApiError(error) && error.code === "BUILTIN_GROUP_IMMUTABLE") {
        setError("root", { message: messageForCode(error.code) });
        return;
      }
      if (
        isApiError(error) &&
        error.code === "VALIDATION_FAILED" &&
        error.details.field === "name"
      ) {
        setError("name", { message: messageForCode(error.code) });
        return;
      }
      setError("root", { message: messageForError(error) });
    }
  });

  return (
    <form onSubmit={submit} noValidate>
      {!readOnly && (
        <FormToolbar
          dirty={isDirty}
          pending={isSubmitting}
          submitLabel={mode === "create" ? "Simpan" : "Simpan perubahan"}
          cancelTo={cancelTo}
        />
      )}
      <div className="space-y-6">
        {readOnly && showBuiltinNotice && (
          <Alert tone="info">{messageForCode("BUILTIN_GROUP_IMMUTABLE")}</Alert>
        )}
        {errors.root?.message && <Alert>{errors.root.message}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle>Grup</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div>
              {readOnly ? (
                <>
                  <p className="text-sm font-medium text-ink">Nama grup</p>
                  <p className="mt-1 text-sm text-ink">{defaultValues?.name}</p>
                </>
              ) : (
                <>
                  <Label htmlFor="access-group-name" required>
                    Nama grup
                  </Label>
                  <Input
                    id="access-group-name"
                    className="mt-1"
                    invalid={Boolean(errors.name)}
                    aria-describedby={errors.name ? "access-group-name-error" : undefined}
                    {...register("name")}
                  />
                  {errors.name && (
                    <FieldError id="access-group-name-error">{errors.name.message}</FieldError>
                  )}
                </>
              )}
            </div>

            <div>
              {readOnly ? (
                <>
                  <p className="text-sm font-medium text-ink">Status</p>
                  <div className="mt-1">
                    <Badge tone={defaultValues?.isActive ? "success" : "neutral"}>
                      {defaultValues?.isActive ? "Aktif" : "Nonaktif"}
                    </Badge>
                  </div>
                </>
              ) : (
                <Switch
                  className="sm:pt-6"
                  label="Aktif"
                  description="Grup dinonaktifkan, tidak dihapus."
                  {...register("isActive")}
                />
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Izin</CardTitle>
          </CardHeader>
          <CardContent>
            <PermissionChecklist
              intro="Centang izin untuk grup ini. “Hak tinggi” berarti setara Administrator, jadi berikan dengan hati-hati."
              permissions={permissions}
              value={selectedPermissions}
              onChange={readOnly ? undefined : onPermissionsChange}
              readOnly={readOnly}
            />
          </CardContent>
        </Card>

        {showHint && (
          <Alert tone="warning" className="text-sm">
            Grup ini memberi hak setara Administrator: {highPrivileges.join(", ")}.
          </Alert>
        )}
      </div>
    </form>
  );
}
