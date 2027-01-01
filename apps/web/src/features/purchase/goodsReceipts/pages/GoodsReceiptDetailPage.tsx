import { useParams } from "react-router-dom";

import { PATHS } from "@/paths";
import { PageError } from "@/shared/components/PageError";
import { PageHeader } from "@/shared/components/PageHeader";
import { PageLoading } from "@/shared/components/PageLoading";
import { EMPTY_PLACEHOLDER, formatDate, formatDateTime, formatDecimalString, formatMoney } from "@/shared/format";
import { FlashNotice } from "@/shared/list/FlashNotice";
import { Badge } from "@/shared/ui/Badge";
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

import { useGoodsReceipt } from "../hooks/useGoodsReceipts";

const back = { to: PATHS.purchase.goodsReceipts.list, label: "Penerimaan barang" };

/** GoodsReceiptDetailPage shows a posted receipt. It never changes. */
export function GoodsReceiptDetailPage() {
  const { goodsReceiptId = "" } = useParams<{ goodsReceiptId: string }>();
  const query = useGoodsReceipt(goodsReceiptId);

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
      <PageHeader back={back} title={data.documentNumber} meta={<Badge tone="success">Diposting</Badge>} />
      <FlashNotice />

      <Card>
        <CardHeader>
          <CardTitle>Data penerimaan</CardTitle>
        </CardHeader>
        <CardContent>
          <DataList>
            <DataItem label="Tanggal">{formatDate(data.receiptDate)}</DataItem>
            <DataItem label="Pemasok">{data.supplier.name}</DataItem>
            <DataItem label="No. surat jalan/faktur">{data.supplierReference ?? EMPTY_PLACEHOLDER}</DataItem>
            <DataItem label="Total" valueClassName="tabular-nums">
              {formatMoney(data.totalAmount)}
            </DataItem>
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
                <TableHeaderCell className="text-right">Masuk stok</TableHeaderCell>
                <TableHeaderCell>Nomor batch</TableHeaderCell>
                <TableHeaderCell>Kedaluwarsa</TableHeaderCell>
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
                    {formatDecimalString(line.quantity)} {line.unitName}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatDecimalString(line.baseQuantity)} {line.baseUnitName}
                  </TableCell>
                  <TableCell>{line.batchNumber ?? EMPTY_PLACEHOLDER}</TableCell>
                  <TableCell>{formatDate(line.expiryDate)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(line.totalAmount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
