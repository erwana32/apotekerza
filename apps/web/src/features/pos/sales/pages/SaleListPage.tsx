import { useState } from "react";

import { PATHS } from "@/paths";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { CreateAction } from "@/shared/components/CreateAction";
import { PageHeader } from "@/shared/components/PageHeader";
import { ViewAction } from "@/shared/components/ViewAction";
import { downloadCsv } from "@/shared/csv";
import { formatDate, formatDateTime, formatMoney } from "@/shared/format";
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

import { useSaleList } from "../hooks/useSales";

/** SaleListPage is the list view of sales (ADR-0010): newest first, with search, CSV, and print. */
export function SaleListPage() {
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search);
  const query = useSaleList(debounced);
  const sales = query.data?.pages.flatMap((page) => page.items) ?? [];
  const pager = usePagedRows({
    rows: sales,
    hasMore: Boolean(query.hasNextPage),
    isFetchingMore: query.isFetchingNextPage,
    fetchMore: () => void query.fetchNextPage(),
    resetKey: debounced,
  });

  const exportCsv = () => {
    downloadCsv(
      "penjualan.csv",
      ["Nomor", "Tanggal", "Waktu", "Total", "Kasir"],
      sales.map((sale) => [
        sale.documentNumber,
        sale.saleDate,
        formatDateTime(sale.createdAt),
        sale.totalAmount,
        sale.createdBy?.displayName ?? "Sistem",
      ]),
    );
  };

  const cashier = (variant?: "secondary") => (
    <PermissionGate permission="pos.sale.create">
      <CreateAction to={PATHS.pos.cashier} label="Penjualan baru" variant={variant} />
    </PermissionGate>
  );

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Daftar penjualan" actions={cashier()} />

      <ListToolbar
        search={{ value: search, onChange: setSearch, label: "Cari penjualan", placeholder: "Nomor penjualan" }}
        onExportCsv={exportCsv}
        exportDisabled={sales.length === 0}
      />

      {query.isLoading ? (
        <Spinner label="Memuat penjualan…" />
      ) : query.isError ? (
        <ListError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <Card className="flex min-h-0 flex-col overflow-hidden">
          <CardContent className="flex min-h-0 flex-col p-0">
            {sales.length === 0 ? (
              <ListEmpty
                noun="penjualan"
                hasFilter={Boolean(search)}
                onReset={() => setSearch("")}
                create={cashier("secondary")}
              />
            ) : (
              <Table stickyHeader scrollX fill>
                <TableHead>
                  <TableRow>
                    <NumberHeaderCell />
                    <TableHeaderCell>Nomor</TableHeaderCell>
                    <TableHeaderCell>Tanggal</TableHeaderCell>
                    <TableHeaderCell className="text-right">Total</TableHeaderCell>
                    <TableHeaderCell>Kasir</TableHeaderCell>
                    <TableHeaderCell className="text-right">Aksi</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {pager.rows.map((sale, index) => (
                    <TableRow key={sale.id}>
                      <NumberCell index={pager.offset + index} />
                      <TableCell>
                        <TextLink to={PATHS.pos.sales.detail(sale.id)}>{sale.documentNumber}</TextLink>
                      </TableCell>
                      <TableCell>{formatDate(sale.saleDate)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(sale.totalAmount)}</TableCell>
                      <TableCell>{sale.createdBy?.displayName ?? "Sistem"}</TableCell>
                      <TableCell className="text-right">
                        <ViewAction to={PATHS.pos.sales.detail(sale.id)} subject={sale.documentNumber} />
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
