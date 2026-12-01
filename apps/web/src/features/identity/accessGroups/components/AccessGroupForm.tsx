import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { isApiError } from "@/shared/apiClient";
import { messageForCode, messageForError } from "@/shared/errorMessages";
import { Alert } from "@/shared/ui/Alert";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";
import { Spinner } from "@/shared/ui/Spinner";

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
  showBuiltinNotice = readOnly,
  onSubmit,
}: AccessGroupFormProps) {
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<AccessGroupFormValues>({
    resolver: zodResolver(accessGroupFormSchema),
    defaultValues: defaultValues ?? defaultAccessGroupFormValues,
  });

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
    <form className="space-y-6" onSubmit={submit} noValidate>
      {readOnly && showBuiltinNotice && (
        <Alert tone="info">{messageForCode("BUILTIN_GROUP_IMMUTABLE")}</Alert>
      )}
      {errors.root?.message && <Alert>{errors.root.message}</Alert>}

      <Card>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="access-group-name">Nama grup</Label>
            {readOnly ? (
              <p className="mt-1 text-sm text-ink">{defaultValues?.name}</p>
            ) : (
              <>
                <Input
                  id="access-group-name"
                  className="mt-1"
                  invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? "access-group-name-error" : undefined}
                  {...register("name")}
                />
                {errors.name && (
                  <p id="access-group-name-error" className="mt-1 text-sm text-danger">
                    {errors.name.message}
                  </p>
                )}
              </>
            )}
          </div>

          <div>
            <Label htmlFor="access-group-active">Status</Label>
            {readOnly ? (
              <div className="mt-1">
                <Badge tone={defaultValues?.isActive ? "success" : "neutral"}>
                  {defaultValues?.isActive ? "Aktif" : "Nonaktif"}
                </Badge>
              </div>
            ) : (
              <label className="mt-1 flex items-center gap-2 text-sm text-ink">
                <input
                  id="access-group-active"
                  type="checkbox"
                  className="size-4 accent-brand-blue-dark"
                  {...register("isActive")}
                />
                Aktif
              </label>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Izin</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-sm text-ink-muted">
            Centang izin yang diberikan kepada grup ini. Izin dengan tanda “Hak tinggi” setara
            Administrator.
          </p>
          <PermissionChecklist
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

      {!readOnly && (
        <div className="flex items-center gap-2">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? <Spinner label="Menyimpan…" /> : mode === "create" ? "Simpan" : "Simpan perubahan"}
          </Button>
        </div>
      )}
    </form>
  );
}
