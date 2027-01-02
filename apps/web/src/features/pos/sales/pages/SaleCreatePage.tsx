import { Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";

import { PosLayout } from "@/app/layouts/PosLayout";
import { ProductSearchField } from "@/features/masterdata/products/components/ProductSearchField";
import { PATHS } from "@/paths";
import type { CreateSaleRequest, Product, Sale, SalePreview } from "@/shared/api/types";
import { isApiError } from "@/shared/apiClient";
import { useAuth } from "@/shared/auth/AuthProvider";
import { cn } from "@/shared/cn";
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

/** No, product, quantity, unit, price, sub total, remove; from 768 px. */
const LINE_COLUMNS = "items-center gap-2 md:grid-cols-[2rem_minmax(0,1fr)_6rem_7rem_7rem_8rem_2.5rem]";

type CartLine = { key: string; product: Product; unitId: string; quantity: string };

/** No answer, or a server failure: the sale may or may not have been saved. */
const isUnknownOutcome = (failure: unknown) =>
  !isApiError(failure) || failure.status >= 500 || failure.code === "NETWORK_ERROR";

const BLOCKED = {
  not_sold: "Produk ini tidak dijual.",
  prescription: "Memerlukan resep: belum bisa dijual di kasir.",
};

/** What to do when the cart cannot be priced. */
function previewMessage(error: unknown): string {
  const field = isApiError(error) ? String(error.details.field) : "";
  if (field.endsWith("unitPrice")) {
    return "Ada produk yang belum punya harga jual untuk satuannya.";
  }
  if (field.endsWith("unitId")) {
    return "Satuan produk sudah berubah. Hapus barisnya lalu tambahkan lagi.";
  }
  return messageForError(error);
}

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
  const [done, setDone] = useState<Sale | null>(null);
  /**
   * A sale sent without a known result. The cart is locked: only this exact
   * request may be repeated, so nothing is sold twice or lost.
   */
  const [unsaved, setUnsaved] = useState<CreateSaleRequest | null>(null);
  const locked = unsaved !== null;
  const { hasPermission } = useAuth();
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
  const ready = !locked && Boolean(priced) && short.size === 0 && !priced?.lines.some((line) => line.blockedReason);

  const add = (product: Product) => {
    const unit = smallestUnit(product);
    if (!unit || locked) {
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
    setUnsaved(null);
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

  const send = async (body: CreateSaleRequest) => {
    setError("");
    try {
      const { sale } = await create.mutateAsync(body);
      setPaying(false);
      clear();
      setDone(sale);
    } catch (failure) {
      if (isUnknownOutcome(failure)) {
        setUnsaved(body);
        setPaying(false);
        return;
      }
      // A refusal: nothing was saved, so the cart may change again.
      setUnsaved(null);
      const productId = isApiError(failure) ? failure.details.productId : undefined;
      const name = lines.find((line) => line.product.id === productId)?.product.name;
      setError(name ? `${name}: ${messageForError(failure)}` : messageForError(failure));
      if (!isApiError(failure) || failure.code !== "PAYMENT_INSUFFICIENT") {
        setPaying(false);
      }
    }
  };

  const pay = (tendered: string) => {
    if (priced) {
      void send({
        clientRequestId: requestId,
        clientCreatedAt: new Date().toISOString(),
        lines: lines.map((line) => ({ productId: line.product.id, unitId: line.unitId, quantity: line.quantity })),
        tenderedAmount: tendered,
        expectedTotalAmount: priced.totalAmount,
      });
    }
  };

  const backToSearch = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      searchRef.current?.focus();
    }
  };

  const total = lines.length === 0 ? formatMoney("0") : priced ? formatMoney(priced.totalAmount) : "—";

  const cart = (
    <>
      {done && (
        <Alert
          tone="success"
          action={
            <Button variant="ghost" size="sm" onClick={() => setDone(null)}>
              Tutup
            </Button>
          }
        >
          {`${done.documentNumber} tersimpan. Kembalian ${formatMoney(done.changeAmount)}.`}
        </Alert>
      )}
      {unsaved && (
        <Alert
          tone="warning"
          action={
            <Button variant="secondary" size="sm" loading={create.isPending} onClick={() => void send(unsaved)}>
              Coba simpan lagi
            </Button>
          }
        >
          Penjualan ini belum pasti tersimpan. Keranjang dikunci agar tidak terjual dua kali.
          {hasPermission("pos.sale.read") && (
            <>
              {" "}
              <Link className="underline" to={PATHS.pos.sales.list} target="_blank">
                Periksa daftar penjualan
              </Link>
            </>
          )}
        </Alert>
      )}
      {error && !paying && <Alert>{error}</Alert>}
      <Card className="overflow-hidden">
        <CardContent className="p-0">
          <div aria-hidden="true" className={cn(LINE_COLUMNS, "hidden border-b border-line bg-surface-muted px-3 py-2 text-xs font-semibold text-ink-muted md:grid")}>
            <span>No.</span>
            <span>Produk</span>
            <span className="text-right">Jumlah</span>
            <span>Satuan</span>
            <span className="text-right">Harga</span>
            <span className="text-right">Sub total</span>
            <span />
          </div>
          {lines.length === 0 ? (
            <p className="py-10 text-center text-sm text-ink-muted">Cari produk untuk mulai menjual.</p>
          ) : (
            <ul className="divide-y divide-line">
              {lines.map((line, index) => {
                const row = priced?.lines[index];
                const name = line.product.name;
                return (
                  <li key={line.key} className={cn(LINE_COLUMNS, "grid grid-cols-2 px-3 py-2")}>
                    <span className="hidden text-sm tabular-nums text-ink-muted md:block">{index + 1}</span>
                    <div className="col-span-2 min-w-0 md:col-span-1">
                      <span className="block text-sm text-ink">{name}</span>
                      <span className="block text-xs text-ink-muted">
                        {row ? `stok ${formatDecimalString(row.availableQuantity)} ${row.baseUnitName}` : line.product.code}
                      </span>
                      {row?.blockedReason && (
                        <span className="block text-xs font-medium text-danger">{BLOCKED[row.blockedReason]}</span>
                      )}
                      {row && short.has(line.product.id) && (
                        <span className="block text-xs font-medium text-danger">Stok tidak cukup.</span>
                      )}
                    </div>
                    <QuantityInput
                      id={`sale-quantity-${line.key}`}
                      aria-label={`Jumlah ${name}`}
                      disabled={locked}
                      value={line.quantity}
                      onValueChange={(quantity) => update(line.key, { quantity })}
                      onKeyDown={backToSearch}
                    />
                    <Select
                      aria-label={`Satuan ${name}`}
                      disabled={locked}
                      value={line.unitId}
                      onChange={(event) => update(line.key, { unitId: event.target.value })}
                    >
                      {line.product.units.map((unit) => (
                        <option key={unit.unitId} value={unit.unitId}>
                          {unit.unitName}
                        </option>
                      ))}
                    </Select>
                    <span className="text-right text-sm tabular-nums text-ink">
                      <span className="text-xs text-ink-muted md:hidden">Harga </span>
                      {row ? formatMoney(row.unitPrice) : "—"}
                    </span>
                    <span className="text-right text-sm font-medium tabular-nums text-ink">
                      <span className="text-xs font-normal text-ink-muted md:hidden">Sub total </span>
                      {row ? formatMoney(row.totalAmount) : "—"}
                    </span>
                    <Button
                      variant="danger-ghost"
                      size="icon"
                      className="col-span-2 justify-self-end md:col-span-1"
                      aria-label={`Hapus ${name}`}
                      disabled={locked}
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

  /** The search across the top with the large total beside it. */
  const bar = (
    <Card>
      <CardContent className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 flex-1">
          {hasPermission("ms.product.read") ? (
            <ProductSearchField onPick={add} autoFocus inputRef={searchRef} disabled={locked} className="max-w-xl" />
          ) : (
            <Alert tone="warning">Untuk mencari produk, akun ini perlu izin melihat produk. Hubungi Administrator.</Alert>
          )}
        </div>
        <p className="text-right text-2xl font-bold tabular-nums text-ink" aria-live="polite">
          <span className="sr-only">Total </span>
          {total}
        </p>
      </CardContent>
    </Card>
  );

  const summary = (
    <Card>
      <CardContent className="space-y-3">
        <dl className="space-y-1 text-sm tabular-nums">
          <div className="flex justify-between gap-3">
            <dt className="text-ink-muted">Sub total</dt>
            <dd className="text-ink">{total}</dd>
          </div>
          <div className="flex justify-between gap-3 border-t border-line pt-1 text-base font-semibold text-ink">
            <dt>Total</dt>
            <dd>{total}</dd>
          </div>
        </dl>
        {request !== "" && !priced && !preview.isError && <Spinner label="Menghitung…" />}
        {preview.isError && request === debounced && (
          <Alert>
            {previewMessage(preview.error)}
          </Alert>
        )}
        <Button variant="confirm" className="w-full" disabled={!ready} onClick={openPayment}>
          Bayar (F2)
        </Button>
        <Button variant="secondary" className="w-full" disabled={lines.length === 0} onClick={clear}>
          {locked ? "Sudah saya periksa, mulai baru" : "Kosongkan"}
        </Button>
      </CardContent>
    </Card>
  );

  return (
    <div>
      <PageHeader title="Kasir" />
      <PosLayout bar={bar} cart={cart} summary={summary} />
      {paying && priced && (
        <PaymentDialog
          total={priced.totalAmount}
          saving={create.isPending}
          error={error}
          onClose={() => setPaying(false)}
          onPay={pay}
        />
      )}
    </div>
  );
}
