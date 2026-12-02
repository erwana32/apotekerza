import { Link, useParams } from "react-router-dom";

import { contactRoles } from "@/features/masterdata/contacts/contactRoles";
import { PATHS } from "@/paths";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { PageHeader } from "@/shared/components/PageHeader";
import { messageForError } from "@/shared/errorMessages";
import { EMPTY_PLACEHOLDER, formatDateTime } from "@/shared/format";
import { HistoryPanel } from "@/shared/history/HistoryPanel";
import { Alert } from "@/shared/ui/Alert";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";
import { Spinner } from "@/shared/ui/Spinner";

import { useContact } from "../hooks/useContacts";

/** ContactDetailPage is the read-only view of one contact, with its history. */
export function ContactDetailPage() {
  const { contactId = "" } = useParams<{ contactId: string }>();
  const query = useContact(contactId);

  if (!contactId) {
    return <Alert>Kontak tidak ditemukan.</Alert>;
  }
  if (query.isLoading) {
    return <Spinner label="Memuat kontak…" />;
  }
  if (query.isError) {
    return <Alert>{messageForError(query.error)}</Alert>;
  }
  const data = query.data;
  if (!data) {
    return <Spinner label="Memuat kontak…" />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={data.name}
        description={contactRoles(data)}
        actions={
          <PermissionGate permission="masterdata.contact.write">
            <Button asChild>
              <Link to={PATHS.masterdata.contacts.edit(data.id)}>Ubah</Link>
            </Button>
          </PermissionGate>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Data kontak</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-ink-muted">Nama</dt>
              <dd className="mt-1 text-sm text-ink">{data.name}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Peran</dt>
              <dd className="mt-1 text-sm text-ink">{contactRoles(data)}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Alamat</dt>
              <dd className="mt-1 text-sm text-ink">{data.address ?? EMPTY_PLACEHOLDER}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Telepon</dt>
              <dd className="mt-1 text-sm text-ink">{data.phone ?? EMPTY_PLACEHOLDER}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Email</dt>
              <dd className="mt-1 text-sm text-ink">{data.email ?? EMPTY_PLACEHOLDER}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Catatan</dt>
              <dd className="mt-1 text-sm text-ink">{data.notes ?? EMPTY_PLACEHOLDER}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Status</dt>
              <dd className="mt-1">
                <Badge tone={data.isActive ? "success" : "neutral"}>
                  {data.isActive ? "Aktif" : "Nonaktif"}
                </Badge>
              </dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Dibuat</dt>
              <dd className="mt-1 text-sm text-ink">{formatDateTime(data.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Dibuat oleh</dt>
              <dd className="mt-1 text-sm text-ink">{data.createdBy?.displayName ?? "Sistem"}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Diubah oleh</dt>
              <dd className="mt-1 text-sm text-ink">{data.updatedBy?.displayName ?? "Sistem"}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <HistoryPanel entity="contact" entityId={data.id} />
    </div>
  );
}
