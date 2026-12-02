import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { isApiError } from "@/shared/apiClient";
import { messageForError } from "@/shared/errorMessages";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";
import { Spinner } from "@/shared/ui/Spinner";

import { contactFormSchema, type ContactFormValues } from "../schemas/contactFormSchema";

/** Field-scoped Indonesian messages for a `VALIDATION_FAILED` from the server. */
const FIELD_MESSAGES: Record<string, string> = {
  name: "Nama kontak wajib diisi.",
  isSupplier: "Pilih minimal satu peran: pemasok atau pelanggan.",
  isCustomer: "Pilih minimal satu peran: pemasok atau pelanggan.",
  isPbf: "PBF hanya dapat dipilih untuk pemasok.",
  isActive: "Status kontak tidak valid.",
};

export type ContactFormProps = {
  mode: "create" | "edit";
  readOnly?: boolean;
  defaultValues: ContactFormValues;
  onSubmit?: (values: ContactFormValues) => Promise<void> | void;
};

/**
 * ContactForm is the create, edit, and read-only form of a contact. Patients
 * and doctors are not contacts; a contact is a supplier, a customer, or both,
 * and only a supplier can be a PBF. Deactivation replaces deletion.
 */
export function ContactForm({ mode, readOnly = false, defaultValues, onSubmit }: ContactFormProps) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ContactFormValues>({
    resolver: zodResolver(contactFormSchema),
    defaultValues,
  });

  const submit = handleSubmit(async (values) => {
    if (readOnly || !onSubmit) {
      return;
    }
    try {
      await onSubmit(values);
    } catch (error) {
      const field = isApiError(error) ? error.details.field : undefined;
      if (typeof field === "string" && Object.hasOwn(FIELD_MESSAGES, field)) {
        setError(field as keyof ContactFormValues, { message: FIELD_MESSAGES[field] });
        return;
      }
      setError("root", { message: messageForError(error) });
    }
  });

  return (
    <form className="space-y-6" onSubmit={submit} noValidate>
      {errors.root?.message && <Alert>{errors.root.message}</Alert>}

      <Card>
        <CardHeader>
          <CardTitle>Data kontak</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="contact-name">Nama kontak</Label>
            <Input
              id="contact-name"
              className="mt-1"
              disabled={readOnly}
              invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? "contact-name-error" : undefined}
              {...register("name")}
            />
            {errors.name && (
              <p id="contact-name-error" className="mt-1 text-sm text-danger">
                {errors.name.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="contact-supplier">Peran</Label>
            <div className="mt-1 space-y-2">
              <label className="flex items-center gap-2 text-sm text-ink">
                <input
                  id="contact-supplier"
                  type="checkbox"
                  className="size-4 accent-brand-blue-dark"
                  disabled={readOnly}
                  aria-describedby={errors.isSupplier ? "contact-supplier-error" : undefined}
                  {...register("isSupplier")}
                />
                Pemasok
              </label>
              <label className="flex items-center gap-2 text-sm text-ink">
                <input
                  id="contact-customer"
                  type="checkbox"
                  className="size-4 accent-brand-blue-dark"
                  disabled={readOnly}
                  aria-describedby={errors.isSupplier ? "contact-supplier-error" : undefined}
                  {...register("isCustomer")}
                />
                Pelanggan
              </label>
              <label className="flex items-center gap-2 text-sm text-ink">
                <input
                  id="contact-pbf"
                  type="checkbox"
                  className="size-4 accent-brand-blue-dark"
                  disabled={readOnly}
                  aria-describedby={errors.isPbf ? "contact-pbf-error" : undefined}
                  {...register("isPbf")}
                />
                PBF (pedagang besar farmasi, hanya untuk pemasok)
              </label>
            </div>
            {errors.isSupplier && (
              <p id="contact-supplier-error" className="mt-1 text-sm text-danger">
                {errors.isSupplier.message}
              </p>
            )}
            {errors.isPbf && (
              <p id="contact-pbf-error" className="mt-1 text-sm text-danger">
                {errors.isPbf.message}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="contact-address">Alamat</Label>
              <Input id="contact-address" className="mt-1" disabled={readOnly} {...register("address")} />
            </div>
            <div>
              <Label htmlFor="contact-phone">Telepon</Label>
              <Input id="contact-phone" className="mt-1" disabled={readOnly} {...register("phone")} />
            </div>
            <div>
              <Label htmlFor="contact-email">Email</Label>
              <Input id="contact-email" className="mt-1" disabled={readOnly} {...register("email")} />
            </div>
          </div>

          <div>
            <Label htmlFor="contact-notes">Catatan</Label>
            <Input id="contact-notes" className="mt-1" disabled={readOnly} {...register("notes")} />
          </div>

          <div>
            <Label htmlFor="contact-active">Status</Label>
            <label className="mt-1 flex items-center gap-2 text-sm text-ink">
              <input
                id="contact-active"
                type="checkbox"
                className="size-4 accent-brand-blue-dark"
                disabled={readOnly}
                {...register("isActive")}
              />
              Aktif
            </label>
            <p className="mt-1 text-sm text-ink-muted">Kontak dinonaktifkan, tidak dihapus.</p>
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
