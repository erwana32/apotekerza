import { useState } from "react";

import { PATHS } from "@/paths";
import { useAuth } from "@/shared/auth/AuthProvider";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { CreateAction } from "@/shared/components/CreateAction";
import { PageHeader } from "@/shared/components/PageHeader";
import { ViewAction } from "@/shared/components/ViewAction";
import { downloadCsv } from "@/shared/csv";
import { EMPTY_PLACEHOLDER, formatDate, formatMoney } from "@/shared/format";
import type { ActiveFilter } from "@/shared/list/FilterDialog";
import { FlashNotice } from "@/shared/list/FlashNotice";
import { ListEmpty } from "@/shared/list/ListEmpty";
import { ListError } from "@/shared/list/ListError";
import { ListPager } from "@/shared/list/ListPager";
import { ListToolbar } from "@/shared/list/ListToolbar";
import { usePagedRows } from "@/shared/list/usePagedRows";
import { Card, CardContent } from "@/shared/ui/Card";
import { Spinner } from "@/shared/ui/Spinner";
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
import { TextLink } from "@/shared/ui/TextLink";
import { useDebouncedValue } from "@/shared/useDebouncedValue";

import { ReceiptStatusBadge } from "../components/ReceiptStatusBadge";
import { SupplierFilter, type SupplierChoice } from "../components/SupplierFilter";
import { useGoodsReceiptList } from "../hooks/useGoodsReceipts";

/**
 * GoodsReceiptListPage is the list view of goods receipts (ADR-0010): newest
 * first, server search and supplier filter, CSV export of the loaded rows, and
 * print.
 */
export function GoodsReceiptListPage() {
  const { hasPermission } = useAuth();
  const [search, setSearch] = useState("");
  const [supplier, setSupplier] = useState<SupplierChoice | null>(null);
  const debouncedSearch = useDebouncedValue(search);
  const query = useGoodsReceiptList({ search: debouncedSearch, supplierId: supplier?.id });
  const receipts = query.data?.pages.flatMap((page) => page.items) ?? [];
  const pager = usePagedRows({
    rows: receipts,
    hasMore: Boolean(query.hasNextPage),
    isFetchingMore: query.isFetchingNextPage,
    fetchMore: () => void query.fetchNextPage(),
    resetKey: JSON.stringify([debouncedSearch, supplier?.id]),
  });

  const exportCsv = () => {
    downloadCsv(
      "penerimaan-barang.csv",
      ["Nomor", "Tanggal", "Pemasok", "No. surat jalan/faktur", "Total", "Status", "Alasan pembatalan", "Dibuat oleh"],
      receipts.map((receipt) => [
        receipt.documentNumber,
        receipt.receiptDate,
        receipt.supplier.name,
        receipt.supplierReference ?? "",
        receipt.totalAmount,
        receipt.status === "cancelled" ? "Dibatalkan" : "Diposting",
        receipt.cancelReason ?? "",
        receipt.createdBy?.displayName ?? "Sistem",
      ]),
    );
  };

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Penerimaan barang"
        actions={
          <PermissionGate permission="purchase.receipt.write">
            <CreateAction to={PATHS.purchase.goodsReceipts.create} label="Penerimaan barang baru" />
          </PermissionGate>
        }
      />

      <FlashNotice />

      <ListToolbar
        search={{
          value: search,
          onChange: setSearch,
          label: "Cari penerimaan barang",
          placeholder: "Nomor, pemasok, atau no. faktur",
        }}
        filter={
          hasPermission("ms.contact.read")
            ? {
                onReset: () => setSupplier(null),
                active: [
                  supplier && {
                    key: "supplier",
                    label: `Pemasok: ${supplier.name}`,
                    onRemove: () => setSupplier(null),
                  },
                ].filter((item): item is ActiveFilter => Boolean(item)),
                fields: <SupplierFilter value={supplier} onChange={setSupplier} />,
              }
            : undefined
        }
        onExportCsv={exportCsv}
        exportDisabled={receipts.length === 0}
      />

      {query.isLoading ? (
        <Spinner label="Memuat penerimaan barang…" />
      ) : query.isError ? (
        <ListError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <Card className="flex min-h-0 flex-col overflow-hidden">
          <CardContent className="flex min-h-0 flex-col p-0">
            {receipts.length === 0 ? (
              <ListEmpty
                noun="penerimaan barang"
                hasFilter={Boolean(search || supplier)}
                onReset={() => {
                  setSearch("");
                  setSupplier(null);
                }}
                create={
                  <PermissionGate permission="purchase.receipt.write">
                    <CreateAction
                      to={PATHS.purchase.goodsReceipts.create}
                      label="Penerimaan barang baru"
                      variant="secondary"
                    />
                  </PermissionGate>
                }
              />
            ) : (
              <Table stickyHeader scrollX fill>
                <TableHead>
                  <TableRow>
                    <NumberHeaderCell />
                    <TableHeaderCell>Nomor</TableHeaderCell>
                    <TableHeaderCell>Tanggal</TableHeaderCell>
                    <TableHeaderCell>Pemasok</TableHeaderCell>
                    <TableHeaderCell>No. surat jalan/faktur</TableHeaderCell>
                    <TableHeaderCell className="text-right">Total</TableHeaderCell>
                    <TableHeaderCell>Status</TableHeaderCell>
                    <TableHeaderCell>Dibuat oleh</TableHeaderCell>
                    <TableHeaderCell className="text-right">Aksi</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {pager.rows.map((receipt, index) => (
                    <TableRow key={receipt.id}>
                      <NumberCell index={pager.offset + index} />
                      <TableCell>
                        <TextLink to={PATHS.purchase.goodsReceipts.detail(receipt.id)}>
                          {receipt.documentNumber}
                        </TextLink>
                      </TableCell>
                      <TableCell>{formatDate(receipt.receiptDate)}</TableCell>
                      <TableCell>{receipt.supplier.name}</TableCell>
                      <TableCell>{receipt.supplierReference ?? EMPTY_PLACEHOLDER}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatMoney(receipt.totalAmount)}
                      </TableCell>
                      <TableCell>
                        <ReceiptStatusBadge status={receipt.status} />
                        {receipt.cancelReason && (
                          <span className="block max-w-56 truncate text-xs text-ink-muted" title={receipt.cancelReason}>
                            {receipt.cancelReason}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>{receipt.createdBy?.displayName ?? "Sistem"}</TableCell>
                      <TableCell className="text-right">
                        <ViewAction
                          to={PATHS.purchase.goodsReceipts.detail(receipt.id)}
                          subject={receipt.documentNumber}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      <ListPager pager={pager} />
    </div>
  );
}
