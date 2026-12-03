import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import { isApiError } from "@/shared/apiClient";
import { messageForCode, messageForError } from "@/shared/errorMessages";
import { Alert } from "@/shared/ui/Alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";
import { PercentInput } from "@/shared/ui/PercentInput";
import { FieldError, FieldHint } from "@/shared/ui/FieldMessage";
import { FormToolbar } from "@/shared/components/FormToolbar";
import { Switch } from "@/shared/ui/Switch";
import { useUnsavedChangesWarning } from "@/shared/useUnsavedChangesWarning";

import {
  PERCENT_RULE,
  taxRuleFormSchema,
  type TaxRuleFormValues,
} from "../schemas/taxRuleFormSchema";

/** Field-scoped Indonesian messages for a `VALIDATION_FAILED` from the server. */
const FIELD_MESSAGES: Record<string, string> = {
  name: "Nama aturan pajak tidak valid. Periksa isian ini.",
  ratePercent: PERCENT_RULE,
  isActive: "Status aturan pajak tidak valid. Periksa isian ini.",
};

/** The fields that show an error message under their control. */
const DISPLAYED_FIELDS = new Set(["name", "ratePercent"]);

export type TaxRuleFormProps = {
  mode: "create" | "edit";
  /** The detail page shows the same form without controls or a save button. */
  readOnly?: boolean;
  /** Where "Batal" goes; without it the toolbar has no cancel button. */
  cancelTo?: string;
  defaultValues: TaxRuleFormValues;
  onSubmit?: (values: TaxRuleFormValues) => Promise<void> | void;
};

/**
 * TaxRuleForm is the create, edit, and read-only form of a tax rule. The rate is
 * a decimal string (never a float); the backend rejects duplicates with
 * TAX_RULE_NAME_TAKEN, which is shown next to the name field. Deactivating a
 * rule replaces deletion.
 */
export function TaxRuleForm({
  mode,
  readOnly = false,
  cancelTo,
  defaultValues,
  onSubmit,
}: TaxRuleFormProps) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<TaxRuleFormValues>({
    resolver: zodResolver(taxRuleFormSchema),
    defaultValues,
  });

  useUnsavedChangesWarning(isDirty && !isSubmitting && !readOnly);

  const submit = handleSubmit(async (values) => {
    if (readOnly || !onSubmit) {
      return;
    }
    try {
      await onSubmit(values);
    } catch (error) {
      if (isApiError(error) && error.code === "TAX_RULE_NAME_TAKEN") {
        setError("name", { message: messageForCode(error.code) });
        return;
      }
      const field = isApiError(error) ? error.details.field : undefined;
      if (typeof field === "string" && Object.hasOwn(FIELD_MESSAGES, field)) {
        // Only name and rate show a message under them; the active switch is
        // reported at the top so a failed save is never silent.
        setError(DISPLAYED_FIELDS.has(field) ? (field as keyof TaxRuleFormValues) : "root", {
          message: FIELD_MESSAGES[field],
        });
        return;
      }
      setError("root", { message: messageForError(error) });
    }
  });

  return (
    <form onSubmit={submit} noValidate className={readOnly ? "view-mode" : undefined}>
      <FormToolbar
        editable={!readOnly}
        dirty={isDirty}
        pending={isSubmitting}
        submitLabel={mode === "create" ? "Simpan" : "Simpan perubahan"}
        cancelTo={cancelTo}
      />
      {errors.root?.message && <Alert className="mb-6">{errors.root.message}</Alert>}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Aturan pajak</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="tax-rule-name" required>
                Nama aturan pajak
              </Label>
              <Input
                id="tax-rule-name"
                className="mt-1"
                disabled={readOnly}
                invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? "tax-rule-name-error" : undefined}
                {...register("name")}
              />
              {errors.name && <FieldError id="tax-rule-name-error">{errors.name.message}</FieldError>}
            </div>

            <div>
              <Label htmlFor="tax-rule-rate" required>
                Tarif (%)
              </Label>
              <Controller
                control={control}
                name="ratePercent"
                render={({ field }) => (
                  <PercentInput
                    id="tax-rule-rate"
                    className="mt-1"
                    allowEmpty
                    disabled={readOnly}
                    invalid={Boolean(errors.ratePercent)}
                    aria-describedby={errors.ratePercent ? "tax-rule-rate-error" : "tax-rule-rate-hint"}
                    value={field.value}
                    onValueChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
              {errors.ratePercent ? (
                <FieldError id="tax-rule-rate-error">{errors.ratePercent.message}</FieldError>
              ) : (
                <FieldHint id="tax-rule-rate-hint">
                  {mode === "edit"
                    ? "Berlaku juga untuk produk yang sudah memakai aturan ini."
                    : "Persen dari 0 sampai 100, misalnya 11 atau 11,5."}
                </FieldHint>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Status</CardTitle>
          </CardHeader>
          <CardContent>
            <Switch
              label="Aktif"
              description="Aturan pajak dinonaktifkan, tidak dihapus."
              disabled={readOnly}
              {...register("isActive")}
            />
          </CardContent>
        </Card>
      </div>
    </form>
  );
}
