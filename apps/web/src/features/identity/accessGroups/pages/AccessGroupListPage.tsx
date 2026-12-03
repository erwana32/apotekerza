import { useState } from "react";

import { PATHS } from "@/paths";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { CreateAction } from "@/shared/components/CreateAction";
import { EditAction } from "@/shared/components/EditAction";
import { ViewAction } from "@/shared/components/ViewAction";
import { PageHeader } from "@/shared/components/PageHeader";
import { downloadCsv } from "@/shared/csv";
import { formatDateTime, formatNumber } from "@/shared/format";
import { FlashNotice } from "@/shared/list/FlashNotice";
import { ListToolbar } from "@/shared/list/ListToolbar";
import { ListPager } from "@/shared/list/ListPager";
import { usePagedRows } from "@/shared/list/usePagedRows";
import { useDebouncedValue } from "@/shared/useDebouncedValue";
import { Badge } from "@/shared/ui/Badge";
import { Card, CardContent } from "@/shared/ui/Card";
import { Label } from "@/shared/ui/Label";
import { Select } from "@/shared/ui/Select";
import { Spinner } from "@/shared/ui/Spinner";
import { TextLink } from "@/shared/ui/TextLink";
import { ListError } from "@/shared/list/ListError";
import { ListEmpty } from "@/shared/list/ListEmpty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow, NumberCell, NumberHeaderCell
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
  const pager = usePagedRows({
    rows: filtered,
    hasMore: Boolean(query.hasNextPage),
    isFetchingMore: query.isFetchingNextPage,
    fetchMore: () => void query.fetchNextPage(),
    resetKey: JSON.stringify([debouncedSearch, status]),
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
    <div className="flex h-full flex-col">
      <PageHeader
        title="Grup akses"
        actions={
          <PermissionGate permission="identity.group.write">
            <CreateAction to={PATHS.identity.accessGroups.create} label="Grup baru" />
          </PermissionGate>
        }
      />

      <FlashNotice />

      <ListToolbar
        search={{
          value: search,
          onChange: setSearch,
          label: "Cari grup",
          placeholder: "Nama grup",
        }}
        filter={{
          onReset: () => setStatus("all"),
          active:
            status === "all"
              ? []
              : [
                  {
                    key: "status",
                    label: `Status: ${status === "active" ? "Aktif" : "Nonaktif"}`,
                    onRemove: () => setStatus("all"),
                  },
                ],
          fields: (
            <div>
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
          ),
        }}
        onExportCsv={exportCsv}
        exportDisabled={filtered.length === 0}
      />

      {query.isLoading ? (
        <Spinner label="Memuat grup akses…" />
      ) : query.isError ? (
        <ListError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <Card className="flex min-h-0 flex-col overflow-hidden">
          <CardContent className="flex min-h-0 flex-col p-0">
            {filtered.length === 0 ? (
              <ListEmpty
                noun="grup akses"
                hasFilter={Boolean(search || status !== "all")}
                onReset={() => {
                  setSearch("");
                  setStatus("all");
                }}
                create={
                  <PermissionGate permission="identity.group.write">
                    <CreateAction to={PATHS.identity.accessGroups.create} label="Grup baru" variant="secondary" />
                  </PermissionGate>
                }
              />
            ) : (
              <Table stickyHeader scrollX fill>
                <TableHead>
                  <TableRow>
                    <NumberHeaderCell />
                    <TableHeaderCell>Nama</TableHeaderCell>
                    <TableHeaderCell>Status</TableHeaderCell>
                    <TableHeaderCell>Izin</TableHeaderCell>
                    <TableHeaderCell>Diperbarui</TableHeaderCell>
                    <TableHeaderCell className="text-right">Aksi</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {pager.rows.map((group, index) => (
                    <TableRow key={group.id}>
                      <NumberCell index={pager.offset + index} />
                      <TableCell>
                        <TextLink to={PATHS.identity.accessGroups.detail(group.id)}
                        >
                          {group.name}
                        </TextLink>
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
                          <ViewAction to={PATHS.identity.accessGroups.detail(group.id)} subject={group.name} />
                        ) : (
                          <PermissionGate permission="identity.group.write">
                            <EditAction compact to={PATHS.identity.accessGroups.edit(group.id)} subject={group.name} />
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

      <ListPager pager={pager} />
    </div>
  );
}
