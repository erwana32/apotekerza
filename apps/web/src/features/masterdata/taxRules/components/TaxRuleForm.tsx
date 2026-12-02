import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { isApiError } from "@/shared/apiClient";
import { messageForCode, messageForError } from "@/shared/errorMessages";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent } from "@/shared/ui/Card";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";
import { Spinner } from "@/shared/ui/Spinner";

import {
  PERCENT_RULE,
  taxRuleFormSchema,
  type TaxRuleFormValues,
} from "../schemas/taxRuleFormSchema";

/** Field-scoped Indonesian messages for a `VALIDATION_FAILED` from the server. */
const FIELD_MESSAGES: Record<string, string> = {
  name: "Nama aturan pajak tidak valid.",
  ratePercent: PERCENT_RULE,
  isActive: "Status aturan pajak tidak valid.",
};

export type TaxRuleFormProps = {
  mode: "create" | "edit";
  /** The detail page shows the same form without controls or a save button. */
  readOnly?: boolean;
  defaultValues: TaxRuleFormValues;
  onSubmit?: (values: TaxRuleFormValues) => Promise<void> | void;
};

/**
 * TaxRuleForm is the create, edit, and read-only form of a tax rule. The rate is
 * a decimal string (never a float); the backend rejects duplicates with
 * TAX_RULE_NAME_TAKEN, which is shown next to the name field. Deactivating a
 * rule replaces deletion.
 */
export function TaxRuleForm({ mode, readOnly = false, defaultValues, onSubmit }: TaxRuleFormProps) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<TaxRuleFormValues>({
    resolver: zodResolver(taxRuleFormSchema),
    defaultValues,
  });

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
        setError(field as keyof TaxRuleFormValues, { message: FIELD_MESSAGES[field] });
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
          <div>
            <Label htmlFor="tax-rule-name">Nama aturan pajak</Label>
            <Input
              id="tax-rule-name"
              className="mt-1"
              disabled={readOnly}
              invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? "tax-rule-name-error" : undefined}
              {...register("name")}
            />
            {errors.name && (
              <p id="tax-rule-name-error" className="mt-1 text-sm text-danger">
                {errors.name.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="tax-rule-rate">Tarif (%)</Label>
            <Input
              id="tax-rule-rate"
              className="mt-1"
              inputMode="decimal"
              disabled={readOnly}
              invalid={Boolean(errors.ratePercent)}
              aria-describedby={errors.ratePercent ? "tax-rule-rate-error" : "tax-rule-rate-hint"}
              {...register("ratePercent")}
            />
            {errors.ratePercent ? (
              <p id="tax-rule-rate-error" className="mt-1 text-sm text-danger">
                {errors.ratePercent.message}
              </p>
            ) : (
              <p id="tax-rule-rate-hint" className="mt-1 text-sm text-ink-muted">
                {PERCENT_RULE}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="tax-rule-active">Status</Label>
            <label className="mt-1 flex items-center gap-2 text-sm text-ink">
              <input
                id="tax-rule-active"
                type="checkbox"
                className="size-4 accent-brand-blue-dark"
                disabled={readOnly}
                {...register("isActive")}
              />
              Aktif
            </label>
            <p className="mt-1 text-sm text-ink-muted">
              Aturan pajak dinonaktifkan, tidak dihapus.
            </p>
          </div>
        </CardContent>
      </Card>

      {!readOnly && (
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? (
            <Spinner label="Menyimpan…" />
          ) : mode === "create" ? (
            "Simpan"
          ) : (
            "Simpan perubahan"
          )}
        </Button>
      )}
    </form>
  );
}
