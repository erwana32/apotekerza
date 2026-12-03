import { useState } from "react";

import { contactRoles } from "@/features/masterdata/contacts/contactRoles";
import { PATHS } from "@/paths";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { CreateAction } from "@/shared/components/CreateAction";
import { EditAction } from "@/shared/components/EditAction";
import { PageHeader } from "@/shared/components/PageHeader";
import { downloadCsv } from "@/shared/csv";
import { EMPTY_PLACEHOLDER } from "@/shared/format";
import { FlashNotice } from "@/shared/list/FlashNotice";
import type { ActiveFilter } from "@/shared/list/FilterDialog";
import { ListToolbar } from "@/shared/list/ListToolbar";
import { ListPager } from "@/shared/list/ListPager";
import { usePagedRows } from "@/shared/list/usePagedRows";
import { useDebouncedValue } from "@/shared/useDebouncedValue";
import { Badge } from "@/shared/ui/Badge";
import { Card, CardContent } from "@/shared/ui/Card";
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

import { useContactList } from "../hooks/useContacts";

/**
 * ContactListPage is the list view of contacts (ADR-0010): server search and
 * supplier/customer filters, a browser-side PBF filter on the loaded rows,
 * CSV export of those rows, and print.
 */
export function ContactListPage() {
  const [search, setSearch] = useState("");
  const [supplier, setSupplier] = useState(false);
  const [customer, setCustomer] = useState(false);
  const [pbf, setPbf] = useState(false);
  const debouncedSearch = useDebouncedValue(search);
  const query = useContactList({
    search: debouncedSearch,
    isSupplier: supplier || undefined,
    isCustomer: customer || undefined,
  });
  const contacts = (query.data?.pages.flatMap((page) => page.items) ?? []).filter(
    (contact) => !pbf || contact.isPbf,
  );
  const pager = usePagedRows({
    rows: contacts,
    hasMore: Boolean(query.hasNextPage),
    isFetchingMore: query.isFetchingNextPage,
    fetchMore: () => void query.fetchNextPage(),
    resetKey: JSON.stringify([debouncedSearch, supplier, customer, pbf]),
  });

  const exportCsv = () => {
    downloadCsv(
      "kontak.csv",
      ["Nama", "Peran", "Telepon", "Email", "Status", "Dibuat oleh", "Diubah oleh"],
      contacts.map((contact) => [
        contact.name,
        contactRoles(contact),
        contact.phone ?? "",
        contact.email ?? "",
        contact.isActive ? "Aktif" : "Nonaktif",
        contact.createdBy?.displayName ?? "Sistem",
        contact.updatedBy?.displayName ?? "Sistem",
      ]),
    );
  };

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Kontak"
        actions={
          <PermissionGate permission="masterdata.contact.write">
            <CreateAction to={PATHS.masterdata.contacts.create} label="Kontak baru" />
          </PermissionGate>
        }
      />

      <FlashNotice />

      <ListToolbar
        search={{
          value: search,
          onChange: setSearch,
          label: "Cari kontak",
          placeholder: "Nama kontak",
        }}
        filter={{
          onReset: () => {
            setSupplier(false);
            setCustomer(false);
            setPbf(false);
          },
          active: [
            supplier && { key: "supplier", label: "Peran: Pemasok", onRemove: () => setSupplier(false) },
            customer && { key: "customer", label: "Peran: Pelanggan", onRemove: () => setCustomer(false) },
            pbf && { key: "pbf", label: "Peran: PBF", onRemove: () => setPbf(false) },
          ].filter((item): item is ActiveFilter => Boolean(item)),
          fields: (
            <div role="group" aria-labelledby="contact-filter-role">
              <span id="contact-filter-role" className="text-sm font-medium text-ink">
                Peran
              </span>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
                <label className="flex items-center gap-2 text-sm text-ink">
                  <input
                    id="contact-filter-supplier"
                    type="checkbox"
                    className="size-4 accent-brand-green-dark"
                    checked={supplier}
                    onChange={(event) => setSupplier(event.target.checked)}
                  />
                  Pemasok
                </label>
                <label className="flex items-center gap-2 text-sm text-ink">
                  <input
                    id="contact-filter-customer"
                    type="checkbox"
                    className="size-4 accent-brand-green-dark"
                    checked={customer}
                    onChange={(event) => setCustomer(event.target.checked)}
                  />
                  Pelanggan
                </label>
                <label className="flex items-center gap-2 text-sm text-ink">
                  <input
                    id="contact-filter-pbf"
                    type="checkbox"
                    className="size-4 accent-brand-green-dark"
                    checked={pbf}
                    onChange={(event) => setPbf(event.target.checked)}
                  />
                  PBF
                </label>
              </div>
            </div>
          ),
        }}
        onExportCsv={exportCsv}
        exportDisabled={contacts.length === 0}
      />

      {query.isLoading ? (
        <Spinner label="Memuat kontak…" />
      ) : query.isError ? (
        <ListError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <Card className="flex min-h-0 flex-col overflow-hidden">
          <CardContent className="flex min-h-0 flex-col p-0">
            {contacts.length === 0 ? (
              <ListEmpty
                noun="kontak"
                hasFilter={Boolean(search || supplier || customer || pbf)}
                onReset={() => {
                  setSearch("");
                  setSupplier(false);
                  setCustomer(false);
                  setPbf(false);
                }}
                create={
                  <PermissionGate permission="masterdata.contact.write">
                    <CreateAction to={PATHS.masterdata.contacts.create} label="Kontak baru" variant="secondary" />
                  </PermissionGate>
                }
              />
            ) : (
              <Table stickyHeader scrollX fill>
                <TableHead>
                  <TableRow>
                    <NumberHeaderCell />
                    <TableHeaderCell>Nama</TableHeaderCell>
                    <TableHeaderCell>Peran</TableHeaderCell>
                    <TableHeaderCell>Telepon</TableHeaderCell>
                    <TableHeaderCell>Email</TableHeaderCell>
                    <TableHeaderCell>Status</TableHeaderCell>
                    <TableHeaderCell>Dibuat oleh</TableHeaderCell>
                    <TableHeaderCell>Diubah oleh</TableHeaderCell>
                    <TableHeaderCell className="text-right">Aksi</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {pager.rows.map((contact, index) => (
                    <TableRow key={contact.id}>
                      <NumberCell index={pager.offset + index} />
                      <TableCell>
                        <TextLink to={PATHS.masterdata.contacts.detail(contact.id)}
                        >
                          {contact.name}
                        </TextLink>
                      </TableCell>
                      <TableCell>{contactRoles(contact)}</TableCell>
                      <TableCell>{contact.phone ?? EMPTY_PLACEHOLDER}</TableCell>
                      <TableCell>{contact.email ?? EMPTY_PLACEHOLDER}</TableCell>
                      <TableCell>
                        <Badge tone={contact.isActive ? "success" : "neutral"}>
                          {contact.isActive ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </TableCell>
                      <TableCell>{contact.createdBy?.displayName ?? "Sistem"}</TableCell>
                      <TableCell>{contact.updatedBy?.displayName ?? "Sistem"}</TableCell>
                      <TableCell className="text-right">
                        <PermissionGate permission="masterdata.contact.write">
                          <EditAction compact to={PATHS.masterdata.contacts.edit(contact.id)} subject={contact.name} />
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
