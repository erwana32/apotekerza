import { useState, type FormEvent } from "react";

import { formatMoney } from "@/shared/format";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Dialog } from "@/shared/ui/Dialog";
import { Label } from "@/shared/ui/Label";
import { MoneyInput } from "@/shared/ui/MoneyInput";

import { changeOf, quickAmounts } from "../posMath";

export type PaymentDialogProps = {
  total: string;
  saving: boolean;
  error: string;
  onClose: () => void;
  onPay: (tendered: string) => void;
};

/** PaymentDialog takes the cash of a sale and shows the change before saving. */
export function PaymentDialog({ total, saving, error, onClose, onPay }: PaymentDialogProps) {
  const [tendered, setTendered] = useState("");
  const change = tendered === "" ? null : changeOf(tendered, total);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (change !== null && !saving) {
      onPay(tendered);
    }
  };

  return (
    <Dialog open title="Pembayaran tunai" onClose={onClose} busy={saving}>
      <form className="space-y-4" onSubmit={submit} noValidate>
        <p className="flex items-baseline justify-between">
          <span className="text-sm text-ink-muted">Total</span>
          <span className="text-2xl font-bold tabular-nums text-ink">{formatMoney(total)}</span>
        </p>
        {error && <Alert>{error}</Alert>}
        <div>
          <Label htmlFor="sale-tendered">Uang diterima</Label>
          <MoneyInput
            id="sale-tendered"
            className="mt-1"
            allowEmpty
            value={tendered}
            onValueChange={setTendered}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => setTendered(total)}>
            Uang pas
          </Button>
          {quickAmounts(total).map((amount) => (
            <Button key={amount} variant="secondary" size="sm" onClick={() => setTendered(amount)}>
              {formatMoney(amount)}
            </Button>
          ))}
        </div>
        <p className="flex items-baseline justify-between" aria-live="polite">
          <span className="text-sm text-ink-muted">{tendered !== "" && change === null ? "Uang kurang" : "Kembalian"}</span>
          <span className="text-2xl font-bold tabular-nums text-ink">{change === null ? "—" : formatMoney(change)}</span>
        </p>
        <div className="flex items-center justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Kembali
          </Button>
          <Button type="submit" variant="confirm" disabled={change === null} loading={saving}>
            {saving ? "Menyimpan…" : "Simpan penjualan"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
