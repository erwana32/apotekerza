import { useState } from "react";

import { useAuth } from "@/shared/auth/AuthProvider";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { CreateAction } from "@/shared/components/CreateAction";
import { EditAction } from "@/shared/components/EditAction";
import { MasterDialog, type MasterEntry } from "@/shared/components/MasterDialog";
import type { MasterFormValues } from "@/shared/components/masterFormSchema";
import { PageHeader } from "@/shared/components/PageHeader";
import { ViewAction } from "@/shared/components/ViewAction";
import { downloadCsv } from "@/shared/csv";
import { useDebouncedValue } from "@/shared/useDebouncedValue";
import { Badge } from "@/shared/ui/Badge";
import { Card, CardContent } from "@/shared/ui/Card";
import { Label } from "@/shared/ui/Label";
import { Select } from "@/shared/ui/Select";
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

import { FlashNotice } from "./FlashNotice";
import { ListEmpty } from "./ListEmpty";
import { ListError } from "./ListError";
import { ListPager } from "./ListPager";
import { ListToolbar } from "./ListToolbar";
import { usePagedRows } from "./usePagedRows";

/** Server-side filters every small master list has. */
export type MasterListParams = {
  search?: string;
  isActive?: boolean;
};

/** The part of an infinite query the list reads; `useInfiniteQuery` satisfies it. */
export type MasterListQuery<T> = {
  data?: { pages: { items: T[]; nextCursor?: string }[] };
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => unknown;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => unknown;
};

/** Every word and permission that tells one small master from another. */
export type MasterCopy = {
  /** The screen and menu title: "Kategori produk". */
  title: string;
  /** The master in lower case and in full: "kategori produk". */
  noun: string;
  /** The master in lower case, short, for the hint under the name: "kategori". */
  hintNoun: string;
  /** The create button: "Kategori produk baru". */
  createLabel: string;
  /** The write permission of the master. */
  writePermission: string;
  /** The audit entity of the history in the dialog. */
  historyEntity: string;
  /** The error code that means "this name is taken". */
  nameTakenCode: string;
  /** The file name of the CSV export. */
  csvFile: string;
};

export type MasterListPageProps<T extends MasterEntry> = {
  copy: MasterCopy;
  useList: (params: MasterListParams) => MasterListQuery<T>;
  useCreate: () => { mutateAsync: (body: { name: string; headName?: string }) => Promise<T> };
  useUpdate: () => {
    mutateAsync: (variables: { id: string; body: { name: string; headName?: string; isActive: boolean } }) => Promise<T>;
  };
  /** Gudang's optional kepala gudang field, shown in the shared master dialog. */
  extraField?: { label: string; hint: string };
};

type StatusFilter = "all" | "active" | "inactive";
type DialogState<T> = { mode: "create" } | { mode: "edit" | "view"; entry: T } | null;

/**
 * MasterListPage is the whole screen of a small master (Kategori produk, Satuan,
 * and later Gudang and Rak; docs/design-system.md, section 3): the list view
 * with server search and status, the pager, CSV export and print, and the one
 * `MasterDialog` for create, edit, and read-only view. Each master is a few lines
 * that give it its words, its hooks, and its permission, so a second copy of the
 * screen never exists.
 */
export function MasterListPage<T extends MasterEntry>({
  copy,
  useList,
  useCreate,
  useUpdate,
  extraField,
}: MasterListPageProps<T>) {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission(copy.writePermission);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [dialog, setDialog] = useState<DialogState<T>>(null);
  const [notice, setNotice] = useState<string | undefined>();
  const debouncedSearch = useDebouncedValue(search);
  const isActive = status === "all" ? undefined : status === "active";
  const query = useList({ search: debouncedSearch, isActive });
  const create = useCreate();
  const update = useUpdate();

  const rows = query.data?.pages.flatMap((page) => page.items) ?? [];
  const hasFilter = debouncedSearch.trim() !== "" || status !== "all";
  const pager = usePagedRows({
    rows,
    hasMore: Boolean(query.hasNextPage),
    isFetchingMore: query.isFetchingNextPage,
    fetchMore: () => void query.fetchNextPage(),
    resetKey: JSON.stringify([debouncedSearch, status]),
  });

  const resetFilters = () => {
    setSearch("");
    setStatus("all");
  };

  const exportCsv = () => {
    downloadCsv(
      copy.csvFile,
      ["Nama", "Status", "Dibuat oleh", "Diubah oleh"],
      rows.map((row) => [
        row.name,
        row.isActive ? "Aktif" : "Nonaktif",
        row.createdBy?.displayName ?? "Sistem",
        row.updatedBy?.displayName ?? "Sistem",
      ]),
    );
  };

  const save = (values: MasterFormValues, entry: T | undefined): Promise<T> => {
    const updateBody: { name: string; headName?: string; isActive: boolean } = {
      name: values.name,
      isActive: values.isActive,
    };
    if (values.headName) updateBody.headName = values.headName;
    const createBody: { name: string; headName?: string } = { name: values.name };
    if (values.headName) createBody.headName = values.headName;
    return entry
      ? update.mutateAsync({ id: entry.id, body: updateBody })
      : create.mutateAsync(createBody);
  };

  const createButton = (variant: "primary" | "secondary") => (
    <PermissionGate permission={copy.writePermission}>
      <CreateAction label={copy.createLabel} variant={variant} onClick={() => setDialog({ mode: "create" })} />
    </PermissionGate>
  );

  return (
    <div className="flex h-full flex-col">
      <PageHeader title={copy.title} actions={createButton("primary")} />

      <FlashNotice message={notice} onDismiss={() => setNotice(undefined)} />

      <ListToolbar
        search={{
          value: search,
          onChange: setSearch,
          label: `Cari ${copy.noun}`,
          placeholder: `Nama ${copy.noun}`,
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
              <Label htmlFor="master-status">Status</Label>
              <Select
                id="master-status"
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
        exportDisabled={rows.length === 0}
      />

      {query.isLoading ? (
        <Spinner label={`Memuat ${copy.noun}…`} />
      ) : query.isError ? (
        <ListError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <Card className="flex min-h-0 flex-col overflow-hidden">
          <CardContent className="flex min-h-0 flex-col p-0">
            {rows.length === 0 ? (
              <ListEmpty
                noun={copy.noun}
                hasFilter={hasFilter}
                onReset={resetFilters}
                create={createButton("secondary")}
              />
            ) : (
              <Table stickyHeader scrollX fill>
                <TableHead>
                  <TableRow>
                    <NumberHeaderCell />
                    <TableHeaderCell>Nama</TableHeaderCell>
                    <TableHeaderCell>Status</TableHeaderCell>
                    <TableHeaderCell>Dibuat oleh</TableHeaderCell>
                    <TableHeaderCell>Diubah oleh</TableHeaderCell>
                    <TableHeaderCell className="text-right">Aksi</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {pager.rows.map((row, index) => (
                    <TableRow key={row.id}>
                      <NumberCell index={pager.offset + index} />
                      <TableCell>{row.name}</TableCell>
                      <TableCell>
                        <Badge tone={row.isActive ? "success" : "neutral"}>
                          {row.isActive ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </TableCell>
                      <TableCell>{row.createdBy?.displayName ?? "Sistem"}</TableCell>
                      <TableCell>{row.updatedBy?.displayName ?? "Sistem"}</TableCell>
                      <TableCell className="text-right">
                        {canWrite ? (
                          <EditAction compact subject={row.name} onClick={() => setDialog({ mode: "edit", entry: row })} />
                        ) : (
                          <ViewAction subject={row.name} onClick={() => setDialog({ mode: "view", entry: row })} />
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

      <MasterDialog<T>
        open={dialog !== null}
        onClose={() => setDialog(null)}
        noun={copy.noun}
        hintNoun={copy.hintNoun}
        nameTakenCode={copy.nameTakenCode}
        historyEntity={copy.historyEntity}
        extraField={extraField}
        entry={dialog && dialog.mode !== "create" ? dialog.entry : undefined}
        readOnly={dialog?.mode === "view"}
        save={save}
        onSaved={(saved) => setNotice(`${copy.title} ${saved.name} disimpan.`)}
      />
    </div>
  );
}
