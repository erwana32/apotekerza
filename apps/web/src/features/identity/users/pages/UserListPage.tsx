import { useState } from "react";
import { Link } from "react-router-dom";

import { useAccessGroupOptions } from "@/features/identity/accessGroups/hooks/useAccessGroups";
import { groupLabel } from "@/features/identity/users/groupLabel";
import { PATHS } from "@/paths";
import { useAuth } from "@/shared/auth/AuthProvider";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { CreateAction } from "@/shared/components/CreateAction";
import { EditAction } from "@/shared/components/EditAction";
import { PageHeader } from "@/shared/components/PageHeader";
import { downloadCsv } from "@/shared/csv";
import { messageForError } from "@/shared/errorMessages";
import { formatDateTime } from "@/shared/format";
import { FlashNotice } from "@/shared/list/FlashNotice";
import { ListToolbar } from "@/shared/list/ListToolbar";
import { LoadMore } from "@/shared/list/LoadMore";
import { useDebouncedValue } from "@/shared/useDebouncedValue";
import { Alert } from "@/shared/ui/Alert";
import { Badge } from "@/shared/ui/Badge";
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
    <div>
      <PageHeader
        title="Pengguna"
        description="Akun yang dapat masuk ke apotek ini beserta grup aksesnya."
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
        filters={
          <div className="w-full sm:w-44">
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
        }
        onExportCsv={exportCsv}
        exportDisabled={filtered.length === 0}
      />

      {query.isLoading ? (
        <Spinner label="Memuat pengguna…" />
      ) : query.isError ? (
        <Alert>{messageForError(query.error)}</Alert>
      ) : (
        <Card>
          <CardContent className="p-0">
            {filtered.length === 0 ? (
              <EmptyState>Belum ada pengguna yang cocok.</EmptyState>
            ) : (
              <Table>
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
                  {filtered.map((user, index) => (
                    <TableRow key={user.id}>
                      <NumberCell index={index} />
                      <TableCell>
                        <Link
                          className="font-medium text-brand-blue-dark hover:underline"
                          to={PATHS.identity.users.detail(user.id)}
                        >
                          {user.username}
                        </Link>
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

      <LoadMore
        hasMore={Boolean(query.hasNextPage)}
        isLoading={query.isFetchingNextPage}
        onClick={() => void query.fetchNextPage()}
      />
    </div>
  );
}
