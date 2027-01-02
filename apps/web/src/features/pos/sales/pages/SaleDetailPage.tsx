import { useParams } from "react-router-dom";

import { PATHS } from "@/paths";
import { PageError } from "@/shared/components/PageError";
import { PageHeader } from "@/shared/components/PageHeader";
import { PageLoading } from "@/shared/components/PageLoading";
import { formatDate, formatDateTime, formatDecimalString, formatMoney } from "@/shared/format";
import { PrintButton } from "@/shared/list/PrintButton";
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

import { useSale } from "../hooks/useSales";

const back = { to: PATHS.pos.sales.list, label: "Daftar penjualan" };

/** SaleDetailPage shows a posted sale. It is read-only: cancelling a sale is not built. */
export function SaleDetailPage() {
  const { saleId = "" } = useParams<{ saleId: string }>();
  const query = useSale(saleId);

  if (query.isError) {
    return <PageError title="Penjualan" back={back} error={query.error} onRetry={() => void query.refetch()} />;
  }
  const data = query.data;
  if (!data) {
    return <PageLoading title="Penjualan" back={back} label="Memuat penjualan…" />;
  }

  return (
    <div className="space-y-4">
      <PageHeader
        back={back}
        title={data.documentNumber}
        meta={<Badge tone="success">Diposting</Badge>}
        actions={<PrintButton />}
      />

      <Card>
        <CardHeader>
          <CardTitle>Data penjualan</CardTitle>
        </CardHeader>
        <CardContent>
          <DataList>
            <DataItem label="Tanggal">{formatDate(data.saleDate)}</DataItem>
            <DataItem label="Waktu simpan">{formatDateTime(data.createdAt)}</DataItem>
            <DataItem label="Kasir">{data.createdBy?.displayName ?? "Sistem"}</DataItem>
            <DataItem label="Pembayaran">Tunai</DataItem>
          </DataList>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Barang terjual</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table scrollX>
            <TableHead>
              <TableRow>
                <NumberHeaderCell />
                <TableHeaderCell>Produk</TableHeaderCell>
                <TableHeaderCell className="text-right">Jumlah</TableHeaderCell>
                <TableHeaderCell className="text-right">Harga/satuan</TableHeaderCell>
                <TableHeaderCell className="text-right">Total</TableHeaderCell>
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
                  <TableCell className="text-right tabular-nums">{formatMoney(line.unitPrice)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(line.totalAmount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <dl className="ml-auto max-w-xs space-y-1 p-4 text-sm tabular-nums">
            {(
              [
                ["Total", data.totalAmount],
                ["Uang diterima", data.tenderedAmount],
                ["Kembalian", data.changeAmount],
              ] as const
            ).map(([name, value]) => (
              <div key={name} className="flex justify-between gap-3 first:font-semibold">
                <dt>{name}</dt>
                <dd>{formatMoney(value)}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}
