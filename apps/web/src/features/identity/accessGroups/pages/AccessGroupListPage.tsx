import { useState } from "react";
import { Link } from "react-router-dom";

import { PATHS } from "@/paths";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { PageHeader } from "@/shared/components/PageHeader";
import { downloadCsv } from "@/shared/csv";
import { messageForError } from "@/shared/errorMessages";
import { formatDateTime, formatNumber } from "@/shared/format";
import { ListToolbar } from "@/shared/list/ListToolbar";
import { LoadMore } from "@/shared/list/LoadMore";
import { useDebouncedValue } from "@/shared/useDebouncedValue";
import { Alert } from "@/shared/ui/Alert";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent } from "@/shared/ui/Card";
import { Label } from "@/shared/ui/Label";
import { Select } from "@/shared/ui/Select";
import { EmptyState, Spinner } from "@/shared/ui/Spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/shared/ui/Table";

import { useAccessGroupList } from "../hooks/useAccessGroups";

type StatusFilter = "all" | "active" | "inactive";

/**
 * AccessGroupListPage is the list view of access groups (ADR-0010): server
 * search, a client-side active/inactive filter, CSV export of the loaded rows,
 * and print.
 */
export function AccessGroupListPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const debouncedSearch = useDebouncedValue(search);
  const query = useAccessGroupList(debouncedSearch);

  const groups = query.data?.pages.flatMap((page) => page.items) ?? [];
  const filtered = groups.filter((group) => {
    if (status === "active") {
      return group.isActive;
    }
    if (status === "inactive") {
      return !group.isActive;
    }
    return true;
  });

  const exportCsv = () => {
    downloadCsv(
      "grup-akses.csv",
      ["Nama", "Status", "Jumlah izin", "Diperbarui"],
      filtered.map((group) => [
        group.name,
        group.isActive ? "Aktif" : "Nonaktif",
        group.permissions.length,
        formatDateTime(group.updatedAt),
      ]),
    );
  };

  return (
    <div>
      <PageHeader
        title="Grup Akses"
        description="Nama grup dan izin yang diberikan kepada penggunanya."
        actions={
          <PermissionGate permission="identity.group.write">
            <Button asChild>
              <Link to={PATHS.identity.accessGroups.create}>Grup baru</Link>
            </Button>
          </PermissionGate>
        }
      />

      <ListToolbar
        search={{
          value: search,
          onChange: setSearch,
          label: "Cari grup",
          placeholder: "Nama grup",
        }}
        filters={
          <div className="w-full sm:w-44">
            <Label htmlFor="access-group-status">Status</Label>
            <Select
              id="access-group-status"
              className="mt-1"
              value={status}
              onChange={(event) => setStatus(event.target.value as StatusFilter)}
            >
              <option value="all">Semua</option>
              <option value="active">Aktif</option>
              <option value="inactive">Nonaktif</option>
            </Select>
          </div>
        }
        onExportCsv={exportCsv}
        exportDisabled={filtered.length === 0}
      />

      {query.isLoading ? (
        <Spinner label="Memuat grup akses…" />
      ) : query.isError ? (
        <Alert>{messageForError(query.error)}</Alert>
      ) : (
        <Card>
          <CardContent className="p-0">
            {filtered.length === 0 ? (
              <EmptyState>Belum ada grup akses yang cocok.</EmptyState>
            ) : (
              <Table>
                <TableHead>
                  <TableRow>
                    <TableHeaderCell>Nama</TableHeaderCell>
                    <TableHeaderCell>Status</TableHeaderCell>
                    <TableHeaderCell>Izin</TableHeaderCell>
                    <TableHeaderCell>Diperbarui</TableHeaderCell>
                    <TableHeaderCell className="text-right">Aksi</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filtered.map((group) => (
                    <TableRow key={group.id}>
                      <TableCell>
                        <Link
                          className="font-medium text-brand-blue-dark hover:underline"
                          to={PATHS.identity.accessGroups.detail(group.id)}
                        >
                          {group.name}
                        </Link>
                        {group.isBuiltin && (
                          <Badge tone="neutral" className="ml-2">
                            Default
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge tone={group.isActive ? "success" : "neutral"}>
                          {group.isActive ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </TableCell>
                      <TableCell>{formatNumber(group.permissions.length)}</TableCell>
                      <TableCell>{formatDateTime(group.updatedAt)}</TableCell>
                      <TableCell className="text-right">
                        {group.isBuiltin ? (
                          <Link
                            className="text-sm font-medium text-brand-blue-dark hover:underline"
                            to={PATHS.identity.accessGroups.detail(group.id)}
                          >
                            Lihat
                          </Link>
                        ) : (
                          <PermissionGate permission="identity.group.write">
                            <Link
                              className="text-sm font-medium text-brand-blue-dark hover:underline"
                              to={PATHS.identity.accessGroups.edit(group.id)}
                            >
                              Ubah
                            </Link>
                          </PermissionGate>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      <LoadMore
        hasMore={Boolean(query.hasNextPage)}
        isLoading={query.isFetchingNextPage}
        onClick={() => void query.fetchNextPage()}
      />
    </div>
  );
}
