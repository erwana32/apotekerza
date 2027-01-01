import { Ban } from "lucide-react";
import { useState } from "react";
import { useParams } from "react-router-dom";

import { PATHS } from "@/paths";
import { isApiError } from "@/shared/apiClient";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { PageError } from "@/shared/components/PageError";
import { PageHeader } from "@/shared/components/PageHeader";
import { PageLoading } from "@/shared/components/PageLoading";
import { EMPTY_PLACEHOLDER, formatDate, formatDateTime, formatDecimalString, formatMoney } from "@/shared/format";
import { FlashNotice } from "@/shared/list/FlashNotice";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";
import { DataItem, DataList } from "@/shared/ui/DataList";
import {
  NumberCell,
  NumberHeaderCell,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/shared/ui/Table";

import { CancelReceiptDialog } from "../components/CancelReceiptDialog";
import { ReceiptStatusBadge } from "../components/ReceiptStatusBadge";
import { useCancelGoodsReceipt, useGoodsReceipt } from "../hooks/useGoodsReceipts";

const TAX_MODES = {
  excluded: "Belum termasuk PPN",
  included: "Sudah termasuk PPN",
  none: "Tanpa PPN",
};

const back = { to: PATHS.purchase.goodsReceipts.list, label: "Penerimaan barang" };

/**
 * GoodsReceiptDetailPage shows a receipt. Its content never changes; a posted one
 * can be cancelled.
 */
export function GoodsReceiptDetailPage() {
  const { goodsReceiptId = "" } = useParams<{ goodsReceiptId: string }>();
  const query = useGoodsReceipt(goodsReceiptId);
  const cancel = useCancelGoodsReceipt(goodsReceiptId);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState("");

  if (query.isError) {
    return (
      <PageError title="Penerimaan barang" back={back} error={query.error} onRetry={() => void query.refetch()} />
    );
  }
  const data = query.data;
  if (!data) {
    return <PageLoading title="Penerimaan barang" back={back} label="Memuat penerimaan barang…" />;
  }

  return (
    <div className="space-y-4">
      <PageHeader
        back={back}
        title={data.documentNumber}
        meta={<ReceiptStatusBadge status={data.status} />}
        actions={
          data.status === "posted" && (
            <PermissionGate permission="purchase.receipt.cancel">
              <Button variant="danger" onClick={() => setConfirming(true)}>
                <Ban className="size-4" aria-hidden="true" />
                Batalkan penerimaan
              </Button>
            </PermissionGate>
          )
        }
      />
      {/* One notice at a time: a cancellation replaces the one of the save. */}
      {notice ? (
        <FlashNotice key="cancel" message={notice} onDismiss={() => setNotice("")} />
      ) : (
        <FlashNotice key="save" />
      )}

      {data.status === "cancelled" && (
        <Card>
          <CardHeader>
            <CardTitle>Pembatalan</CardTitle>
          </CardHeader>
          <CardContent>
            <DataList>
              <DataItem label="Alasan">{data.cancelReason ?? EMPTY_PLACEHOLDER}</DataItem>
              <DataItem label="Dibatalkan oleh">{data.cancelledBy?.displayName ?? "Sistem"}</DataItem>
              <DataItem label="Waktu dibatalkan">
                {data.cancelledAt ? formatDateTime(data.cancelledAt) : EMPTY_PLACEHOLDER}
              </DataItem>
            </DataList>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Data penerimaan</CardTitle>
        </CardHeader>
        <CardContent>
          <DataList>
            <DataItem label="Tanggal penerimaan">{formatDate(data.receiptDate)}</DataItem>
            <DataItem label="Tanggal faktur">{formatDate(data.invoiceDate)}</DataItem>
            <DataItem label="Pemasok">{data.supplier.name}</DataItem>
            <DataItem label="No. surat jalan/faktur">{data.supplierReference ?? EMPTY_PLACEHOLDER}</DataItem>
            <DataItem label="No. Surat Pesanan">{data.orderReference ?? EMPTY_PLACEHOLDER}</DataItem>
            <DataItem label="Gudang penerima">{data.warehouseName ?? EMPTY_PLACEHOLDER}</DataItem>
            <DataItem label="Jenis pembayaran">{data.paymentMethod === "cash" ? "Tunai" : "Kredit"}</DataItem>
            <DataItem label="Jatuh tempo">
              {data.dueDate ? `${formatDate(data.dueDate)} (${data.termDays} hari)` : EMPTY_PLACEHOLDER}
            </DataItem>
            <DataItem label="Catatan">{data.notes ?? EMPTY_PLACEHOLDER}</DataItem>
            <DataItem label="Harga di faktur">{TAX_MODES[data.taxMode]}</DataItem>
            <DataItem label="Dibuat oleh">{data.createdBy?.displayName ?? "Sistem"}</DataItem>
            <DataItem label="Waktu simpan">{formatDateTime(data.createdAt)}</DataItem>
          </DataList>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Barang diterima</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table scrollX>
            <TableHead>
              <TableRow>
                <NumberHeaderCell />
                <TableHeaderCell>Produk</TableHeaderCell>
                <TableHeaderCell className="text-right">Jumlah</TableHeaderCell>
                <TableHeaderCell>Batch / kedaluwarsa</TableHeaderCell>
                <TableHeaderCell className="text-right">Harga/satuan</TableHeaderCell>
                <TableHeaderCell className="text-right">Diskon</TableHeaderCell>
                <TableHeaderCell className="text-right">PPN</TableHeaderCell>
                <TableHeaderCell className="text-right">Total harga</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.lines.map((line, index) => (
                <TableRow key={line.lineNo}>
                  <NumberCell index={index} />
                  <TableCell>
                    <span className="block">{line.productName}</span>
                    <span className="block text-xs text-ink-muted">{line.productCode}</span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <span className="block">
                      {formatDecimalString(line.quantity)} {line.unitName}
                    </span>
                    {line.conversionFactor > 1 && (
                      <span className="block text-xs text-ink-muted">
                        {formatDecimalString(line.baseQuantity)} {line.baseUnitName}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    <span className="block">{line.batchNumber ?? EMPTY_PLACEHOLDER}</span>
                    {line.expiryDate && (
                      <span className="block text-xs text-ink-muted">{formatDate(line.expiryDate)}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {line.unitPrice ? formatMoney(line.unitPrice) : EMPTY_PLACEHOLDER}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(line.discountAmount)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(line.taxAmount)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(line.totalAmount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <dl className="ml-auto max-w-xs space-y-1 p-4 text-sm tabular-nums">
            {(
              [
                ["Sub total", data.subtotalAmount],
                ["Diskon faktur", data.invoiceDiscountAmount],
                [data.taxMode === "included" ? "PPN (sudah termasuk)" : "PPN", data.taxAmount],
                ["Biaya lainnya", data.otherCostAmount],
                ["Cashback", data.cashbackAmount],
                ["Total", data.totalAmount],
              ] as const
            ).map(([name, value]) => (
              <div key={name} className="flex justify-between gap-3 last:font-semibold">
                <dt>{name}</dt>
                <dd>{formatMoney(value)}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <CancelReceiptDialog
        open={confirming}
        documentNumber={data.documentNumber}
        paidInCash={data.paymentMethod === "cash"}
        lines={data.lines}
        onClose={() => setConfirming(false)}
        onCancelReceipt={async (reason) => {
          try {
            await cancel.mutateAsync(reason);
          } catch (error) {
            // Someone else was first: the page has reloaded and shows their cancellation.
            if (!isApiError(error) || error.code !== "GOODS_RECEIPT_ALREADY_CANCELLED") {
              throw error;
            }
            setNotice(`Penerimaan ${data.documentNumber} sudah dibatalkan sebelumnya.`);
            return;
          }
          setNotice(`Penerimaan ${data.documentNumber} dibatalkan.`);
        }}
      />
    </div>
  );
}
