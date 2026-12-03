import { useState } from "react";

import { useAccessGroupOptions } from "@/features/identity/accessGroups/hooks/useAccessGroups";
import { groupLabel } from "@/features/identity/users/groupLabel";
import { PATHS } from "@/paths";
import { useAuth } from "@/shared/auth/AuthProvider";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { CreateAction } from "@/shared/components/CreateAction";
import { EditAction } from "@/shared/components/EditAction";
import { PageHeader } from "@/shared/components/PageHeader";
import { downloadCsv } from "@/shared/csv";
import { formatDateTime } from "@/shared/format";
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

import { useUserList } from "../hooks/useUsers";

type StatusFilter = "all" | "active" | "inactive";

/**
 * UserListPage is the list view of users (ADR-0010): server search, a
 * client-side active/inactive filter, CSV export of the loaded rows, and print.
 */
export function UserListPage() {
  const { hasPermission } = useAuth();
  const canReadGroups = hasPermission("identity.group.read");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const debouncedSearch = useDebouncedValue(search);
  const query = useUserList(debouncedSearch);
  const groups = useAccessGroupOptions(canReadGroups);

  const groupNames = Object.fromEntries(
    (groups.data ?? []).map((group) => [group.id, group.name]),
  );
  const users = query.data?.pages.flatMap((page) => page.items) ?? [];
  const filtered = users.filter((user) => {
    if (status === "active") {
      return user.isActive;
    }
    if (status === "inactive") {
      return !user.isActive;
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
      "pengguna.csv",
      ["Nama pengguna", "Nama tampilan", "Grup", "Status", "Diperbarui"],
      filtered.map((user) => [
        user.username,
        user.displayName,
        groupLabel(user.groupIds, groupNames),
        user.isActive ? "Aktif" : "Nonaktif",
        formatDateTime(user.updatedAt),
      ]),
    );
  };

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Pengguna"
        actions={
          <PermissionGate permission="identity.user.write">
            <CreateAction to={PATHS.identity.users.create} label="Pengguna baru" />
          </PermissionGate>
        }
      />

      <FlashNotice />

      <ListToolbar
        search={{
          value: search,
          onChange: setSearch,
          label: "Cari pengguna",
          placeholder: "Nama pengguna atau nama tampilan",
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
              <Label htmlFor="user-status">Status</Label>
              <Select
                id="user-status"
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
        <Spinner label="Memuat pengguna…" />
      ) : query.isError ? (
        <ListError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <Card className="flex min-h-0 flex-col overflow-hidden">
          <CardContent className="flex min-h-0 flex-col p-0">
            {filtered.length === 0 ? (
              <ListEmpty
                noun="pengguna"
                hasFilter={Boolean(search || status !== "all")}
                onReset={() => {
                  setSearch("");
                  setStatus("all");
                }}
                create={
                  <PermissionGate permission="identity.user.write">
                    <CreateAction to={PATHS.identity.users.create} label="Pengguna baru" variant="secondary" />
                  </PermissionGate>
                }
              />
            ) : (
              <Table stickyHeader scrollX fill>
                <TableHead>
                  <TableRow>
                    <NumberHeaderCell />
                    <TableHeaderCell>Nama pengguna</TableHeaderCell>
                    <TableHeaderCell>Nama tampilan</TableHeaderCell>
                    <TableHeaderCell>Grup</TableHeaderCell>
                    <TableHeaderCell>Status</TableHeaderCell>
                    <TableHeaderCell>Diperbarui</TableHeaderCell>
                    <TableHeaderCell className="text-right">Aksi</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {pager.rows.map((user, index) => (
                    <TableRow key={user.id}>
                      <NumberCell index={pager.offset + index} />
                      <TableCell>
                        <TextLink to={PATHS.identity.users.detail(user.id)}
                        >
                          {user.username}
                        </TextLink>
                      </TableCell>
                      <TableCell>{user.displayName}</TableCell>
                      <TableCell>{groupLabel(user.groupIds, groupNames)}</TableCell>
                      <TableCell>
                        <Badge tone={user.isActive ? "success" : "neutral"}>
                          {user.isActive ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </TableCell>
                      <TableCell>{formatDateTime(user.updatedAt)}</TableCell>
                      <TableCell className="text-right">
                        <PermissionGate permission="identity.user.write">
                          <EditAction compact to={PATHS.identity.users.edit(user.id)} subject={user.displayName} />
                        </PermissionGate>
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
