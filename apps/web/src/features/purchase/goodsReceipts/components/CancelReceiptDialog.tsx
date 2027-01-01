import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";

import { messageForError } from "@/shared/errorMessages";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Dialog } from "@/shared/ui/Dialog";
import { FieldError } from "@/shared/ui/FieldMessage";
import { Label } from "@/shared/ui/Label";
import { Textarea } from "@/shared/ui/Textarea";

import { cancelReceiptFormSchema, type CancelReceiptFormValues } from "../schemas/cancelReceiptFormSchema";

export type CancelReceiptDialogProps = {
  open: boolean;
  documentNumber: string;
  /** A cash receipt puts the money back into Kas, which the dialog says. */
  paidInCash: boolean;
  onClose: () => void;
  onCancelReceipt: (reason: string) => Promise<void>;
};

/** CancelReceiptDialog confirms the cancellation of a posted receipt and asks why. */
export function CancelReceiptDialog({
  open,
  documentNumber,
  paidInCash,
  onClose,
  onCancelReceipt,
}: CancelReceiptDialogProps) {
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CancelReceiptFormValues>({
    resolver: zodResolver(cancelReceiptFormSchema),
    defaultValues: { reason: "" },
  });

  useEffect(() => {
    if (open) {
      reset({ reason: "" });
    }
  }, [open, reset]);

  const submit = handleSubmit(async ({ reason }) => {
    try {
      await onCancelReceipt(reason);
      onClose();
    } catch (error) {
      setError("root", { message: messageForError(error) });
    }
  });

  return (
    <Dialog open={open} title={`Batalkan penerimaan ${documentNumber}`} onClose={onClose} busy={isSubmitting}>
      <form className="space-y-4" onSubmit={submit} noValidate>
        <Alert tone="warning">
          Stok dari penerimaan ini dikeluarkan lagi dan jurnal pembaliknya dibuat dengan tanggal hari ini.
          Pembatalan tidak bisa diurungkan.
          {paidInCash && " Penerimaan ini dibayar tunai: uangnya dicatat kembali ke Kas, jadi pastikan pemasok sudah mengembalikannya."}
        </Alert>

        {errors.root?.message && <Alert>{errors.root.message}</Alert>}

        <div>
          <Label htmlFor="cancel-receipt-reason" required>
            Alasan pembatalan
          </Label>
          <Textarea
            id="cancel-receipt-reason"
            className="mt-1"
            maxLength={200}
            invalid={Boolean(errors.reason)}
            aria-describedby={errors.reason ? "cancel-receipt-reason-error" : undefined}
            {...register("reason")}
          />
          {errors.reason && <FieldError id="cancel-receipt-reason-error">{errors.reason.message}</FieldError>}
        </div>

        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Tidak jadi
          </Button>
          <Button type="submit" variant="danger" loading={isSubmitting}>
            {isSubmitting ? "Membatalkan…" : "Batalkan penerimaan"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
