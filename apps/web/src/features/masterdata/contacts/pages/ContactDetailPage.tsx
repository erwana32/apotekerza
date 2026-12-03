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
import { DataItem, DataList } from "@/shared/ui/DataList";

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
          <DataList>
            <DataItem label="Nama">{data.name}</DataItem>
            <DataItem label="Peran">{contactRoles(data)}</DataItem>
            <DataItem label="Alamat">{data.address ?? EMPTY_PLACEHOLDER}</DataItem>
            <DataItem label="Telepon">{data.phone ?? EMPTY_PLACEHOLDER}</DataItem>
            <DataItem label="Email">{data.email ?? EMPTY_PLACEHOLDER}</DataItem>
            <DataItem label="Catatan">{data.notes ?? EMPTY_PLACEHOLDER}</DataItem>
            <DataItem label="Status"><Badge tone={data.isActive ? "success" : "neutral"}>
                  {data.isActive ? "Aktif" : "Nonaktif"}
                </Badge></DataItem>
          </DataList>
        </CardContent>
      </Card>

      <HistoryPanel entity="contact" entityId={data.id} />
    </div>
  );
}
