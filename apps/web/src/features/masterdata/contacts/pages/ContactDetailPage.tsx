import { useParams } from "react-router-dom";

import { contactRoles } from "@/features/masterdata/contacts/contactRoles";
import { PATHS } from "@/paths";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { EditAction } from "@/shared/components/EditAction";
import { PageError } from "@/shared/components/PageError";
import { PageLoading } from "@/shared/components/PageLoading";
import { PageHeader } from "@/shared/components/PageHeader";
import { RecordMeta } from "@/shared/components/RecordMeta";
import { messageForCode } from "@/shared/errorMessages";
import { EMPTY_PLACEHOLDER } from "@/shared/format";
import { HistoryPanel } from "@/shared/history/HistoryPanel";
import { Badge } from "@/shared/ui/Badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";

import { useContact } from "../hooks/useContacts";

/** ContactDetailPage is the read-only view of one contact, with its history. */
export function ContactDetailPage() {
  const { contactId = "" } = useParams<{ contactId: string }>();
  const query = useContact(contactId);

  if (!contactId) {
    return (
      <PageError
        title="Kontak"
        back={{ to: PATHS.masterdata.contacts.list, label: "Kontak" }}
        message={messageForCode("CONTACT_NOT_FOUND")}
      />
    );
  }
  if (query.isLoading) {
    return (
    <PageLoading
      title="Kontak"
      back={{ to: PATHS.masterdata.contacts.list, label: "Kontak" }}
      label="Memuat kontak…"
    />
  );
  }
  if (query.isError) {
    return (
      <PageError
        title="Kontak"
        back={{ to: PATHS.masterdata.contacts.list, label: "Kontak" }}
        error={query.error}
        onRetry={() => void query.refetch()}
      />
    );
  }
  const data = query.data;
  if (!data) {
    return (
    <PageLoading
      title="Kontak"
      back={{ to: PATHS.masterdata.contacts.list, label: "Kontak" }}
      label="Memuat kontak…"
    />
  );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: PATHS.masterdata.contacts.list, label: "Kontak" }}
        title={data.name}
        description={contactRoles(data)}
        actions={
          <PermissionGate permission="masterdata.contact.write">
            <EditAction to={PATHS.masterdata.contacts.edit(data.id)} />
          </PermissionGate>
        }
        meta={
          <RecordMeta
            createdAt={data.createdAt}
            updatedAt={data.updatedAt}
            createdBy={data.createdBy}
            updatedBy={data.updatedBy}
          />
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
          </dl>
        </CardContent>
      </Card>

      <HistoryPanel entity="contact" entityId={data.id} />
    </div>
  );
}
