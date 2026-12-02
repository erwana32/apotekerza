import { useState } from "react";
import { Link } from "react-router-dom";

import { contactRoles } from "@/features/masterdata/contacts/contactRoles";
import { PATHS } from "@/paths";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { CreateAction } from "@/shared/components/CreateAction";
import { EditAction } from "@/shared/components/EditAction";
import { PageHeader } from "@/shared/components/PageHeader";
import { downloadCsv } from "@/shared/csv";
import { messageForError } from "@/shared/errorMessages";
import { EMPTY_PLACEHOLDER } from "@/shared/format";
import { FlashNotice } from "@/shared/list/FlashNotice";
import { ListToolbar } from "@/shared/list/ListToolbar";
import { LoadMore } from "@/shared/list/LoadMore";
import { useDebouncedValue } from "@/shared/useDebouncedValue";
import { Alert } from "@/shared/ui/Alert";
import { Badge } from "@/shared/ui/Badge";
import { Card, CardContent } from "@/shared/ui/Card";
import { EmptyState, Spinner } from "@/shared/ui/Spinner";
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
    <div>
      <PageHeader
        title="Kontak"
        description="Pemasok, pelanggan, dan PBF. Pasien dan dokter bukan kontak."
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
        filters={
          <div className="flex flex-col gap-2 sm:min-w-52">
            <div className="flex gap-4">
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
            <p className="text-xs text-ink-muted">PBF difilter pada baris yang sudah dimuat.</p>
          </div>
        }
        onExportCsv={exportCsv}
        exportDisabled={contacts.length === 0}
      />

      {query.isLoading ? (
        <Spinner label="Memuat kontak…" />
      ) : query.isError ? (
        <Alert>{messageForError(query.error)}</Alert>
      ) : (
        <Card>
          <CardContent className="p-0">
            {contacts.length === 0 ? (
              <EmptyState>Belum ada kontak yang cocok.</EmptyState>
            ) : (
              <Table>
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
                  {contacts.map((contact, index) => (
                    <TableRow key={contact.id}>
                      <NumberCell index={index} />
                      <TableCell>
                        <Link
                          className="font-medium text-brand-blue-dark hover:underline"
                          to={PATHS.masterdata.contacts.detail(contact.id)}
                        >
                          {contact.name}
                        </Link>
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

      <LoadMore
        hasMore={Boolean(query.hasNextPage)}
        isLoading={query.isFetchingNextPage}
        onClick={() => void query.fetchNextPage()}
      />
    </div>
  );
}
