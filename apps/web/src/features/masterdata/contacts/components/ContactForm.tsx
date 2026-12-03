import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import { isApiError } from "@/shared/apiClient";
import { messageForError } from "@/shared/errorMessages";
import { Alert } from "@/shared/ui/Alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";
import { FieldError, FieldHint } from "@/shared/ui/FieldMessage";
import { FormToolbar } from "@/shared/components/FormToolbar";
import { Switch } from "@/shared/ui/Switch";
import { Textarea } from "@/shared/ui/Textarea";
import { useUnsavedChangesWarning } from "@/shared/useUnsavedChangesWarning";

import {
  contactFormSchema,
  digitsOnly,
  EMAIL_RULE,
  PHONE_RULE,
  type ContactFormValues,
} from "../schemas/contactFormSchema";

/** Field-scoped Indonesian messages for a `VALIDATION_FAILED` from the server. */
const FIELD_MESSAGES: Record<string, string> = {
  name: "Nama kontak wajib diisi.",
  isSupplier: "Pilih minimal satu peran: pemasok atau pelanggan.",
  isCustomer: "Pilih minimal satu peran: pemasok atau pelanggan.",
  isPbf: "PBF hanya dapat dipilih untuk pemasok.",
  phone: PHONE_RULE,
  email: EMAIL_RULE,
  isActive: "Status kontak tidak valid. Periksa isian ini.",
};

/** The fields that show an error message under their control. */
const DISPLAYED_FIELDS = new Set(["name", "isSupplier", "isPbf", "phone", "email"]);

export type ContactFormProps = {
  mode: "create" | "edit";
  readOnly?: boolean;
  /** Where "Batal" goes; without it the toolbar has no cancel button. */
  cancelTo?: string;
  defaultValues: ContactFormValues;
  onSubmit?: (values: ContactFormValues) => Promise<void> | void;
};

/**
 * ContactForm is the create, edit, and read-only form of a contact. Patients
 * and doctors are not contacts; a contact is a supplier, a customer, or both,
 * and only a supplier can be a PBF. Deactivation replaces deletion.
 */
export function ContactForm({
  mode,
  readOnly = false,
  cancelTo,
  defaultValues,
  onSubmit,
}: ContactFormProps) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ContactFormValues>({
    resolver: zodResolver(contactFormSchema),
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
      const field = isApiError(error) ? error.details.field : undefined;
      if (typeof field === "string" && Object.hasOwn(FIELD_MESSAGES, field)) {
        // Only name, the roles, and PBF have a message under them; any other
        // field (the active switch) is reported at the top so it is never silent.
        const shown = field === "isCustomer" ? "isSupplier" : field;
        setError(DISPLAYED_FIELDS.has(shown) ? (shown as keyof ContactFormValues) : "root", {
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
            <CardTitle>Data kontak</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="contact-name" required>
                Nama kontak
              </Label>
              <Input
                id="contact-name"
                className="mt-1"
                disabled={readOnly}
                invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? "contact-name-error" : undefined}
                {...register("name")}
              />
              {errors.name && <FieldError id="contact-name-error">{errors.name.message}</FieldError>}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="contact-phone">Telepon</Label>
                <Controller
                  control={control}
                  name="phone"
                  render={({ field }) => (
                    <Input
                      id="contact-phone"
                      className="mt-1"
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={13}
                      placeholder="Misalnya 081234567890"
                      disabled={readOnly}
                      invalid={Boolean(errors.phone)}
                      aria-describedby="contact-phone-message"
                      value={field.value}
                      onChange={(event) => field.onChange(digitsOnly(event.target.value))}
                      onBlur={field.onBlur}
                    />
                  )}
                />
                {errors.phone ? (
                  <FieldError id="contact-phone-message">{errors.phone.message}</FieldError>
                ) : (
                  !readOnly && (
                    <FieldHint id="contact-phone-message">Angka saja, diawali 08, 10 sampai 13 angka.</FieldHint>
                  )
                )}
              </div>
              <div>
                <Label htmlFor="contact-email">Email</Label>
                <Input
                  id="contact-email"
                  className="mt-1"
                  type="email"
                  inputMode="email"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="Misalnya kontak@contoh.id"
                  disabled={readOnly}
                  invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? "contact-email-error" : undefined}
                  {...register("email")}
                />
                {errors.email && <FieldError id="contact-email-error">{errors.email.message}</FieldError>}
              </div>
            </div>

            <div>
              <Label htmlFor="contact-address">Alamat</Label>
              <Textarea id="contact-address" className="mt-1" disabled={readOnly} {...register("address")} />
            </div>

            <div>
              <Label htmlFor="contact-notes">Catatan</Label>
              <Textarea id="contact-notes" className="mt-1" disabled={readOnly} {...register("notes")} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Peran dan status</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <fieldset
              aria-describedby={
                errors.isSupplier ? "contact-supplier-error" : errors.isPbf ? "contact-pbf-error" : undefined
              }
            >
              <legend className="text-sm font-medium text-ink after:ml-0.5 after:text-danger after:content-['*']">
                Peran
              </legend>
              <div className="mt-2 space-y-2">
                <label className="flex items-center gap-2 text-sm text-ink">
                  <input
                    id="contact-supplier"
                    type="checkbox"
                    className="size-4 accent-brand-green-dark"
                    disabled={readOnly}
                    aria-invalid={Boolean(errors.isSupplier) || undefined}
                    aria-describedby={errors.isSupplier ? "contact-supplier-error" : undefined}
                    {...register("isSupplier")}
                  />
                  Pemasok
                </label>
                <label className="flex items-center gap-2 text-sm text-ink">
                  <input
                    id="contact-customer"
                    type="checkbox"
                    className="size-4 accent-brand-green-dark"
                    disabled={readOnly}
                    aria-invalid={Boolean(errors.isSupplier) || undefined}
                    aria-describedby={errors.isSupplier ? "contact-supplier-error" : undefined}
                    {...register("isCustomer")}
                  />
                  Pelanggan
                </label>
                <label className="flex items-center gap-2 text-sm text-ink">
                  <input
                    id="contact-pbf"
                    type="checkbox"
                    className="size-4 accent-brand-green-dark"
                    disabled={readOnly}
                    aria-invalid={Boolean(errors.isPbf) || undefined}
                    aria-describedby={errors.isPbf ? "contact-pbf-error" : undefined}
                    {...register("isPbf")}
                  />
                  PBF (pedagang besar farmasi, hanya untuk pemasok)
                </label>
              </div>
              {errors.isSupplier && (
                <FieldError id="contact-supplier-error">{errors.isSupplier.message}</FieldError>
              )}
              {errors.isPbf && <FieldError id="contact-pbf-error">{errors.isPbf.message}</FieldError>}
            </fieldset>

            <Switch
              label="Aktif"
              description="Kontak dinonaktifkan, tidak dihapus."
              disabled={readOnly}
              {...register("isActive")}
            />
          </CardContent>
        </Card>
      </div>
    </form>
  );
}
