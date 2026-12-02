import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { isApiError } from "@/shared/apiClient";
import { messageForCode, messageForError } from "@/shared/errorMessages";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";
import { Spinner } from "@/shared/ui/Spinner";

import { companyFormSchema, type CompanyFormValues } from "../schemas/companyFormSchema";

/** Field-scoped Indonesian messages for a `VALIDATION_FAILED` from the server. */
const FIELD_MESSAGES: Record<string, string> = {
  name: "Nama apotek wajib diisi.",
  licenceNumber: "Nomor SIA tidak valid.",
  pharmacistInCharge: "Nama APJ tidak valid.",
  pharmacistSipaNumber: "Nomor SIPA tidak valid.",
  pharmacistStraNumber: "Nomor STRA tidak valid.",
  isActive: "Status apotek tidak valid.",
};

export type CompanyFormProps = {
  defaultValues: CompanyFormValues;
  onSubmit?: (values: CompanyFormValues) => Promise<void> | void;
};

/**
 * CompanyForm edits the pharmacy's identity: name, SIA, APJ details (SIPA and
 * STRA), address, phone, and email. Printed documents snapshot these values
 * when confirmed, so changing them never rewrites an old document (ADR-0010).
 * There is no branch (cabang) creation here.
 */
export function CompanyForm({ defaultValues, onSubmit }: CompanyFormProps) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CompanyFormValues>({
    resolver: zodResolver(companyFormSchema),
    defaultValues,
  });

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
        setError(field as keyof CompanyFormValues, { message: FIELD_MESSAGES[field] });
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
          <CardTitle>Identitas apotek</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="company-name">Nama apotek</Label>
            <Input
              id="company-name"
              className="mt-1"
              invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? "company-name-error" : undefined}
              {...register("name")}
            />
            {errors.name && (
              <p id="company-name-error" className="mt-1 text-sm text-danger">
                {errors.name.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="company-sia">SIA (surat izin apotek)</Label>
            <Input
              id="company-sia"
              className="mt-1"
              invalid={Boolean(errors.licenceNumber)}
              aria-describedby={errors.licenceNumber ? "company-sia-error" : undefined}
              {...register("licenceNumber")}
            />
            {errors.licenceNumber && (
              <p id="company-sia-error" className="mt-1 text-sm text-danger">
                {errors.licenceNumber.message}
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Apoteker penanggung jawab (APJ)</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div>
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

      <Card>
        <CardHeader>
          <CardTitle>Kontak dan alamat</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="company-address">Alamat</Label>
            <Input id="company-address" className="mt-1" {...register("address")} />
          </div>
          <div>
            <Label htmlFor="company-phone">Telepon</Label>
            <Input id="company-phone" className="mt-1" {...register("phone")} />
          </div>
          <div>
            <Label htmlFor="company-email">Email</Label>
            <Input id="company-email" className="mt-1" {...register("email")} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="company-active">Status</Label>
            <label className="mt-1 flex items-center gap-2 text-sm text-ink">
              <input
                id="company-active"
                type="checkbox"
                className="size-4 accent-brand-blue-dark"
                {...register("isActive")}
              />
              Aktif
            </label>
            <p className="mt-1 text-sm text-ink-muted">
              Perubahan SIA dan data APJ muncul pada dokumen baru; dokumen lama tidak diubah.
            </p>
          </div>
        </CardContent>
      </Card>

      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? <Spinner label="Menyimpan…" /> : "Simpan perubahan"}
      </Button>
    </form>
  );
}
