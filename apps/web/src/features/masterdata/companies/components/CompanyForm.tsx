import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { isApiError } from "@/shared/apiClient";
import { messageForCode, messageForError } from "@/shared/errorMessages";
import { Alert } from "@/shared/ui/Alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";
import { FieldError, FieldHint } from "@/shared/ui/FieldMessage";
import { FormToolbar } from "@/shared/components/FormToolbar";
import { Switch } from "@/shared/ui/Switch";
import { Textarea } from "@/shared/ui/Textarea";
import { useUnsavedChangesWarning } from "@/shared/useUnsavedChangesWarning";

import { companyFormSchema, type CompanyFormValues } from "../schemas/companyFormSchema";

/** Field-scoped Indonesian messages for a `VALIDATION_FAILED` from the server. */
const FIELD_MESSAGES: Record<string, string> = {
  name: "Nama apotek wajib diisi.",
  licenceNumber: "Nomor SIA tidak valid. Periksa isian ini.",
  pharmacistInCharge: "Nama APJ tidak valid. Periksa isian ini.",
  pharmacistSipaNumber: "Nomor SIPA tidak valid. Periksa isian ini.",
  pharmacistStraNumber: "Nomor STRA tidak valid. Periksa isian ini.",
  isActive: "Status apotek tidak valid. Periksa isian ini.",
};

/** The fields that show an error message under their control. */
const DISPLAYED_FIELDS = new Set(["name", "licenceNumber"]);

export type CompanyFormProps = {
  /** Where "Batal" goes; without it the toolbar has no cancel button. */
  cancelTo?: string;
  defaultValues: CompanyFormValues;
  onSubmit?: (values: CompanyFormValues) => Promise<void> | void;
};

/**
 * CompanyForm edits the pharmacy's identity: name, SIA, APJ details (SIPA and
 * STRA), address, phone, and email. Printed documents snapshot these values
 * when confirmed, so changing them never rewrites an old document (ADR-0010).
 * There is no branch (cabang) creation here.
 */
export function CompanyForm({ cancelTo, defaultValues, onSubmit }: CompanyFormProps) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<CompanyFormValues>({
    resolver: zodResolver(companyFormSchema),
    defaultValues,
  });

  useUnsavedChangesWarning(isDirty && !isSubmitting);

  const submit = handleSubmit(async (values) => {
    if (!onSubmit) {
      return;
    }
    try {
      await onSubmit(values);
    } catch (error) {
      if (isApiError(error) && error.code === "LICENCE_NUMBER_TAKEN") {
        setError("licenceNumber", { message: messageForCode(error.code) });
        return;
      }
      const field = isApiError(error) ? error.details.field : undefined;
      if (typeof field === "string" && Object.hasOwn(FIELD_MESSAGES, field)) {
        // Only name and SIA show a message under them; any other field is
        // reported at the top so a failed save is never silent.
        setError(DISPLAYED_FIELDS.has(field) ? (field as keyof CompanyFormValues) : "root", {
          message: FIELD_MESSAGES[field],
        });
        return;
      }
      setError("root", { message: messageForError(error) });
    }
  });

  return (
    <form onSubmit={submit} noValidate>
      <FormToolbar
        dirty={isDirty}
        pending={isSubmitting}
        submitLabel="Simpan perubahan"
        cancelTo={cancelTo}
      />
      {errors.root?.message && <Alert className="mb-6">{errors.root.message}</Alert>}

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Identitas apotek</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="company-name" required>
                Nama apotek
              </Label>
              <Input
                id="company-name"
                className="mt-1"
                invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? "company-name-error" : undefined}
                {...register("name")}
              />
              {errors.name && <FieldError id="company-name-error">{errors.name.message}</FieldError>}
            </div>

            <div>
              <Label htmlFor="company-sia">SIA (surat izin apotek)</Label>
              <Input
                id="company-sia"
                className="mt-1"
                invalid={Boolean(errors.licenceNumber)}
                aria-describedby={errors.licenceNumber ? "company-sia-error" : "company-sia-hint"}
                {...register("licenceNumber")}
              />
              {errors.licenceNumber ? (
                <FieldError id="company-sia-error">{errors.licenceNumber.message}</FieldError>
              ) : (
                <FieldHint id="company-sia-hint">
                  Perubahan SIA dan data APJ muncul pada dokumen baru; dokumen lama tidak diubah.
                </FieldHint>
              )}
            </div>

            <Switch label="Aktif" {...register("isActive")} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Apoteker penanggung jawab (APJ)</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="company-apj">Nama APJ</Label>
              <Input id="company-apj" className="mt-1" {...register("pharmacistInCharge")} />
            </div>
            <div>
              <Label htmlFor="company-sipa">SIPA APJ</Label>
              <Input id="company-sipa" className="mt-1" {...register("pharmacistSipaNumber")} />
            </div>
            <div>
              <Label htmlFor="company-stra">STRA APJ</Label>
              <Input id="company-stra" className="mt-1" {...register("pharmacistStraNumber")} />
            </div>
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Kontak dan alamat</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="company-address">Alamat</Label>
              <Textarea id="company-address" className="mt-1" {...register("address")} />
            </div>
            <div>
              <Label htmlFor="company-phone">Telepon</Label>
              <Input id="company-phone" className="mt-1" inputMode="tel" {...register("phone")} />
            </div>
            <div>
              <Label htmlFor="company-email">Email</Label>
              <Input id="company-email" className="mt-1" type="email" {...register("email")} />
            </div>
          </CardContent>
        </Card>
      </div>
    </form>
  );
}
