import { Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import { PosLayout } from "@/app/layouts/PosLayout";
import { ProductSearchField } from "@/features/masterdata/products/components/ProductSearchField";
import type { Product, Sale, SalePreview } from "@/shared/api/types";
import { isApiError } from "@/shared/apiClient";
import { PageHeader } from "@/shared/components/PageHeader";
import { messageForError } from "@/shared/errorMessages";
import { formatDecimalString, formatMoney } from "@/shared/format";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent } from "@/shared/ui/Card";
import { QuantityInput } from "@/shared/ui/QuantityInput";
import { Select } from "@/shared/ui/Select";
import { Spinner } from "@/shared/ui/Spinner";
import { useDebouncedValue } from "@/shared/useDebouncedValue";
import { useUnsavedChangesWarning } from "@/shared/useUnsavedChangesWarning";

import { PaymentDialog } from "../components/PaymentDialog";
import { useCreateSale, useSalePreview } from "../hooks/useSales";
import { addOne, shortProducts, toScaled } from "../posMath";

const MAX_LINES = 100;

type CartLine = { key: string; product: Product; unitId: string; quantity: string };

const BLOCKED = {
  not_sold: "Produk ini tidak dijual.",
  prescription: "Memerlukan resep: belum bisa dijual di kasir.",
};

/** The smallest unit is chosen first, as the one every product has. */
const smallestUnit = (product: Product) =>
  product.units.find((unit) => unit.conversionFactor === 1) ?? product.units[0];

/**
 * SaleCreatePage is the cashier screen (Prompt 2.4): search, cart, and cash
 * payment. Prices, totals, and stock come from the server's preview.
 */
export function SaleCreatePage() {
  const [lines, setLines] = useState<CartLine[]>([]);
  /** One id per cart, so a repeated save cannot sell twice. */
  const [requestId, setRequestId] = useState<string>(() => crypto.randomUUID());
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ sale: Sale; replayed: boolean } | null>(null);
  /** The line whose quantity takes the focus after it is added. */
  const [focusKey, setFocusKey] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const create = useCreateSale();

  useUnsavedChangesWarning(lines.length > 0);

  const priceable = lines.length > 0 && lines.every((line) => toScaled(line.quantity, 4) > 0n);
  const request = priceable
    ? JSON.stringify({
        lines: lines.map((line) => ({ productId: line.product.id, unitId: line.unitId, quantity: line.quantity })),
      })
    : "";
  const debounced = useDebouncedValue(request);
  const preview = useSalePreview(debounced);
  // Only the prices of exactly this cart count.
  const priced: SalePreview | undefined = request !== "" && request === debounced ? preview.data : undefined;

  const short = priced
    ? shortProducts(
        priced.lines.map((line, index) => ({ ...line, quantity: lines[index].quantity })),
      )
    : new Set<string>();
  const ready = Boolean(priced) && short.size === 0 && !priced?.lines.some((line) => line.blockedReason);

  const add = (product: Product) => {
    const unit = smallestUnit(product);
    if (!unit) {
      return;
    }
    setDone(null);
    setError("");
    const same = lines.find((line) => line.product.id === product.id && line.unitId === unit.unitId);
    if (same) {
      // A second scan of the same product is one more of it.
      update(same.key, { quantity: addOne(same.quantity) });
      setFocusKey(same.key);
      return;
    }
    if (lines.length >= MAX_LINES) {
      return;
    }
    const key = crypto.randomUUID();
    setLines([...lines, { key, product, unitId: unit.unitId, quantity: "1" }]);
    setFocusKey(key);
  };

  const update = (key: string, change: Partial<CartLine>) =>
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...change } : line)));

  useEffect(() => {
    if (focusKey) {
      const input = document.getElementById(`sale-quantity-${focusKey}`) as HTMLInputElement | null;
      input?.focus();
      input?.select();
      setFocusKey("");
    }
  }, [focusKey]);

  const clear = () => {
    setLines([]);
    setRequestId(crypto.randomUUID());
    setError("");
    searchRef.current?.focus();
  };

  const openPayment = () => {
    if (ready) {
      setError("");
      setPaying(true);
    }
  };

  const latestOpen = useRef(openPayment);
  latestOpen.current = openPayment;
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "F2") {
        event.preventDefault();
        latestOpen.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const pay = async (tendered: string) => {
    if (!priced) {
      return;
    }
    setError("");
    try {
      const result = await create.mutateAsync({
        clientRequestId: requestId,
        clientCreatedAt: new Date().toISOString(),
        lines: lines.map((line) => ({ productId: line.product.id, unitId: line.unitId, quantity: line.quantity })),
        tenderedAmount: tendered,
        expectedTotalAmount: priced.totalAmount,
      });
      setPaying(false);
      clear();
      setDone(result);
    } catch (failure) {
      const productId = isApiError(failure) ? failure.details.productId : undefined;
      const name = lines.find((line) => line.product.id === productId)?.product.name;
      setError(name ? `${name}: ${messageForError(failure)}` : messageForError(failure));
      // The cart, not the money, has to change.
      if (!isApiError(failure) || !["PAYMENT_INSUFFICIENT", "NETWORK_ERROR", "INTERNAL_ERROR"].includes(failure.code)) {
        setPaying(false);
      }
    }
  };

  const backToSearch = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      searchRef.current?.focus();
    }
  };

  const cart = (
    <>
      {done && (
        <Alert
          tone={done.replayed ? "warning" : "success"}
          action={
            <Button variant="ghost" size="sm" onClick={() => setDone(null)}>
              Tutup
            </Button>
          }
        >
          {done.replayed
            ? `Penjualan ini sudah tersimpan sebelumnya sebagai ${done.sale.documentNumber} (total ${formatMoney(done.sale.totalAmount)}). Periksa sebelum menjual lagi.`
            : `${done.sale.documentNumber} tersimpan. Kembalian ${formatMoney(done.sale.changeAmount)}.`}
        </Alert>
      )}
      {error && !paying && <Alert>{error}</Alert>}
      <Card>
        <CardContent className="space-y-3">
          <ProductSearchField onPick={add} autoFocus inputRef={searchRef} />
          {lines.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-muted">Cari produk untuk mulai menjual.</p>
          ) : (
            <ul className="divide-y divide-line">
              {lines.map((line, index) => {
                const row = priced?.lines[index];
                const name = line.product.name;
                return (
                  <li key={line.key} className="grid grid-cols-2 items-center gap-2 py-3 md:grid-cols-[minmax(0,1fr)_8rem_7rem_8rem_auto]">
                    <div className="col-span-2 min-w-0 md:col-span-1">
                      <span className="block text-sm text-ink">{name}</span>
                      <span className="block text-xs text-ink-muted">
                        {row
                          ? `${formatMoney(row.unitPrice)} · stok ${formatDecimalString(row.availableQuantity)} ${row.baseUnitName}`
                          : line.product.code}
                      </span>
                      {row?.blockedReason && (
                        <span className="block text-xs font-medium text-danger">{BLOCKED[row.blockedReason]}</span>
                      )}
                      {row && short.has(line.product.id) && (
                        <span className="block text-xs font-medium text-danger">Stok tidak cukup.</span>
                      )}
                    </div>
                    <Select
                      aria-label={`Satuan ${name}`}
                      value={line.unitId}
                      onChange={(event) => update(line.key, { unitId: event.target.value })}
                    >
                      {line.product.units.map((unit) => (
                        <option key={unit.unitId} value={unit.unitId}>
                          {unit.unitName}
                        </option>
                      ))}
                    </Select>
                    <QuantityInput
                      id={`sale-quantity-${line.key}`}
                      aria-label={`Jumlah ${name}`}
                      value={line.quantity}
                      onValueChange={(quantity) => update(line.key, { quantity })}
                      onKeyDown={backToSearch}
                    />
                    <span className="text-right text-sm font-medium tabular-nums text-ink">
                      {row ? formatMoney(row.totalAmount) : "—"}
                    </span>
                    <Button
                      variant="danger-ghost"
                      size="icon"
                      className="justify-self-end"
                      aria-label={`Hapus ${name}`}
                      onClick={() => setLines(lines.filter((other) => other.key !== line.key))}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );

  const summary = (
    <Card>
      <CardContent className="space-y-3">
        <p className="flex items-baseline justify-between gap-3" aria-live="polite">
          <span className="text-sm text-ink-muted">Total</span>
          <span className="text-2xl font-bold tabular-nums text-ink">
            {lines.length === 0 ? formatMoney("0") : priced ? formatMoney(priced.totalAmount) : "—"}
          </span>
        </p>
        {request !== "" && !priced && !preview.isError && <Spinner label="Menghitung…" />}
        {preview.isError && request === debounced && (
          <Alert>
            {isApiError(preview.error) && String(preview.error.details.field).endsWith("unitPrice")
              ? "Ada produk yang belum punya harga jual untuk satuannya."
              : messageForError(preview.error)}
          </Alert>
        )}
        <Button variant="confirm" className="w-full" disabled={!ready} onClick={openPayment}>
          Bayar (F2)
        </Button>
        <Button variant="secondary" className="w-full" disabled={lines.length === 0} onClick={clear}>
          Kosongkan
        </Button>
      </CardContent>
    </Card>
  );

  return (
    <div>
      <PageHeader title="Kasir" />
      <PosLayout cart={cart} summary={summary} />
      {paying && priced && (
        <PaymentDialog
          total={priced.totalAmount}
          saving={create.isPending}
          error={error}
          onClose={() => setPaying(false)}
          onPay={(tendered) => void pay(tendered)}
        />
      )}
    </div>
  );
}
