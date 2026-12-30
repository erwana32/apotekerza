import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";

import { isApiError } from "@/shared/apiClient";
import { messageForError } from "@/shared/errorMessages";
import { formatDateTime } from "@/shared/format";
import { EDIT_HISTORY_LIMIT } from "@/shared/history/historyLimits";
import { HistoryPanel } from "@/shared/history/HistoryPanel";
import { Alert } from "@/shared/ui/Alert";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { DataItem, DataList } from "@/shared/ui/DataList";
import { Dialog } from "@/shared/ui/Dialog";
import { FieldError, FieldHint } from "@/shared/ui/FieldMessage";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";
import { Switch } from "@/shared/ui/Switch";

import { MASTER_NAME_MAX_LENGTH, masterFormSchema, type MasterFormValues } from "./masterFormSchema";

/** The part of a small master the dialog reads. The generated types satisfy it. */
export type MasterEntry = {
  id: string;
  name: string;
  isActive: boolean;
  createdAt: string;
  createdBy?: { displayName: string };
  updatedAt: string;
  updatedBy?: { displayName: string };
};

export type MasterDialogProps<T extends MasterEntry> = {
  open: boolean;
  /** Closes the dialog without saving (Batal, Escape, "Tutup"). */
  onClose: () => void;
  /** The master in lower case and in full, for titles: "kategori produk", "satuan". */
  noun: string;
  /** The master in lower case, short, for the hint under the name: "kategori", "satuan". */
  hintNoun: string;
  /** The error code that means "this name is taken", shown under the name field. */
  nameTakenCode: string;
  /** The audit entity of the history under the fields: "product_category", "unit". */
  historyEntity: string;
  /** The entry to change or show. Without it the dialog creates a new one. */
  entry?: T;
  /** Show the entry as values, with only "Tutup" (no write permission). */
  readOnly?: boolean;
  /**
   * Gudang's optional extra field (kepala gudang): shown as an input under the
   * name when provided. Rak and the other small masters leave it unset.
   */
  extraField?: { label: string; hint: string };
  /**
   * Saves the form: a create without `entry`, an update with it. It rejects with
   * the ApiError of the call, which the dialog maps to a message. The caller
   * wraps the generated client in `unwrap` (apps/web/AGENTS.md).
   */
  save: (values: MasterFormValues, entry: T | undefined) => Promise<T>;
  /** Called after a successful save, before the dialog closes. The quick-add "+" selects the new entry here. */
  onSaved: (saved: T, created: boolean) => void;
};

function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * MasterDialog is the one dialog of a small master (docs/design-system.md,
 * section 3, "Small masters"): a master with a name and an active flag has a list
 * route only, and its create, edit, and read-only view are this dialog. It is also
 * the quick-add "+" next to a select inside another form. Create has one field
 * (the name) and a hint; edit adds the active switch and the latest 5 history
 * entries; read-only shows the same entry as values with "Tutup". A duplicate name
 * is a field error under the name, any other failure an alert in the dialog.
 */
export function MasterDialog<T extends MasterEntry>({
  open,
  onClose,
  noun,
  hintNoun,
  nameTakenCode,
  historyEntity,
  entry,
  readOnly = false,
  extraField,
  save,
  onSaved,
}: MasterDialogProps<T>) {
  const editing = entry !== undefined;
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<MasterFormValues>({
    resolver: zodResolver(masterFormSchema),
    defaultValues: { name: "", isActive: true },
  });

  // Each time the dialog opens it starts from the entry (or empty), so nothing typed before is kept.
  useEffect(() => {
    if (open) {
      reset({
        name: entry?.name ?? "",
        isActive: entry?.isActive ?? true,
        ...(extraField && { headName: (entry as MasterFormValues)?.headName ?? "" }),
      });
    }
  }, [open, entry, extraField, reset]);

  const submit = handleSubmit(async (values) => {
    try {
      const saved = await save(values, entry);
      onSaved(saved, !editing);
      onClose();
    } catch (error) {
      if (isApiError(error) && error.code === nameTakenCode) {
        setError("name", { message: messageForError(error) });
        return;
      }
      setError("root", { message: messageForError(error) });
    }
  });

  if (readOnly && entry) {
    return (
      <Dialog open={open} title={`Detail ${noun}`} onClose={onClose}>
        <div className="space-y-4">
          <DataList>
            <DataItem label="Nama" className="sm:col-span-2">
              {entry.name}
            </DataItem>
            {extraField && (
              <DataItem label={extraField.label}>
                {(entry as MasterFormValues).headName ?? "—"}
              </DataItem>
            )}
            <DataItem label="Status">
              <Badge tone={entry.isActive ? "success" : "neutral"}>{entry.isActive ? "Aktif" : "Nonaktif"}</Badge>
            </DataItem>
            <DataItem label="Terakhir diubah">{formatDateTime(entry.updatedAt)}</DataItem>
            <DataItem label="Dibuat oleh">{entry.createdBy?.displayName ?? "Sistem"}</DataItem>
            <DataItem label="Diubah oleh">{entry.updatedBy?.displayName ?? "Sistem"}</DataItem>
          </DataList>
          <HistoryPanel entity={historyEntity} entityId={entry.id} limit={EDIT_HISTORY_LIMIT} />
          <div className="flex justify-end">
            <Button variant="secondary" onClick={onClose}>
              Tutup
            </Button>
          </div>
        </div>
      </Dialog>
    );
  }

  const nameError = errors.name?.message;
  return (
    <Dialog
      open={open}
      title={editing ? `Ubah ${noun}` : `${capitalised(noun)} baru`}
      onClose={onClose}
      busy={isSubmitting}
    >
      <form className="space-y-4" onSubmit={submit} noValidate>
        {errors.root?.message && <Alert>{errors.root.message}</Alert>}

        <div>
          <Label htmlFor="master-name" required>
            Nama
          </Label>
          <Input
            id="master-name"
            className="mt-1"
            autoComplete="off"
            maxLength={MASTER_NAME_MAX_LENGTH + 1}
            invalid={Boolean(nameError)}
            aria-describedby={nameError ? "master-name-error" : "master-name-hint"}
            {...register("name")}
          />
          {nameError ? (
            <FieldError id="master-name-error">{nameError}</FieldError>
          ) : (
            <FieldHint id="master-name-hint">{`Pastikan ${hintNoun} ini belum terdaftar.`}</FieldHint>
          )}
        </div>

        {extraField && (
          <div>
            <Label htmlFor="master-head-name" required={false}>
              {extraField.label}
            </Label>
            <Input
              id="master-head-name"
              className="mt-1"
              autoComplete="off"
              maxLength={81}
              invalid={Boolean(errors.headName?.message)}
              aria-describedby={errors.headName?.message ? "master-head-name-error" : "master-head-name-hint"}
              {...register("headName")}
            />
            {errors.headName?.message ? (
              <FieldError id="master-head-name-error">{errors.headName.message}</FieldError>
            ) : (
              <FieldHint id="master-head-name-hint">{extraField.hint}</FieldHint>
            )}
          </div>
        )}

        {editing && (
          <Switch
            label="Aktif"
            description={`${capitalised(hintNoun)} yang tidak aktif tidak bisa dipilih lagi, tetapi tetap tampil pada produk yang sudah memakainya.`}
            {...register("isActive")}
          />
        )}

        {editing && entry && (
          <HistoryPanel entity={historyEntity} entityId={entry.id} limit={EDIT_HISTORY_LIMIT} />
        )}

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Batal
          </Button>
          <Button type="submit" loading={isSubmitting}>
            {isSubmitting ? "Menyimpan…" : "Simpan"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
