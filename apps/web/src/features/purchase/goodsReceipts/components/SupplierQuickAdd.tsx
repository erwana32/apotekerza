import { useState, type FormEvent } from "react";

import { useCreateContact } from "@/features/masterdata/contacts/hooks/useContacts";
import { digitsOnly, PHONE_PATTERN, PHONE_RULE } from "@/features/masterdata/contacts/schemas/contactFormSchema";
import { messageForError } from "@/shared/errorMessages";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Dialog } from "@/shared/ui/Dialog";
import { FieldError } from "@/shared/ui/FieldMessage";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";
import { Switch } from "@/shared/ui/Switch";

/**
 * SupplierQuickAdd is the dialog behind the "+" next to the supplier of a
 * receipt: enough of a contact to receive from. The rest is filled in Kontak.
 * Render it beside the receipt form, never inside it, so its submit cannot save
 * the receipt.
 */
export function SupplierQuickAdd({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (supplierId: string) => void;
}) {
  return (
    <Dialog open={open} title="Tambah pemasok" onClose={onClose}>
      {open && <SupplierForm onClose={onClose} onSaved={onSaved} />}
    </Dialog>
  );
}

function SupplierForm({ onClose, onSaved }: { onClose: () => void; onSaved: (supplierId: string) => void }) {
  const create = useCreateContact();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [isPbf, setIsPbf] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; phone?: string; root?: string }>({});

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found = {
      name: name.trim() ? undefined : "Nama pemasok wajib diisi.",
      phone: phone === "" || PHONE_PATTERN.test(phone) ? undefined : PHONE_RULE,
    };
    setErrors(found);
    if (found.name || found.phone) {
      return;
    }
    try {
      const contact = await create.mutateAsync({
        name: name.trim(),
        phone: phone || undefined,
        isSupplier: true,
        isCustomer: false,
        isPbf,
        isActive: true,
      });
      onSaved(contact.id);
    } catch (failure) {
      setErrors({ root: messageForError(failure) });
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="space-y-3">
      {errors.root && <Alert>{errors.root}</Alert>}
      <div>
        <Label htmlFor="quick-supplier-name" required>
          Nama pemasok
        </Label>
        <Input
          id="quick-supplier-name"
          className="mt-1"
          autoComplete="off"
          invalid={Boolean(errors.name)}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        {errors.name && <FieldError>{errors.name}</FieldError>}
      </div>
      <div>
        <Label htmlFor="quick-supplier-phone">Nomor telepon</Label>
        <Input
          id="quick-supplier-phone"
          className="mt-1"
          inputMode="numeric"
          autoComplete="off"
          invalid={Boolean(errors.phone)}
          value={phone}
          onChange={(event) => setPhone(digitsOnly(event.target.value))}
        />
        {errors.phone && <FieldError>{errors.phone}</FieldError>}
      </div>
      <Switch
        label="PBF"
        description="Pedagang Besar Farmasi."
        checked={isPbf}
        onChange={(event) => setIsPbf(event.target.checked)}
      />
      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="secondary" onClick={onClose}>
          Batal
        </Button>
        <Button type="submit" loading={create.isPending}>
          Simpan
        </Button>
      </div>
    </form>
  );
}
